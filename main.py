from __future__ import annotations

import os
import re
import sys
from decimal import Decimal
from pathlib import Path

MAX_ENTRY_CHARS = 1000
MAX_CRLF_CHARS = 950
MIN_INGREDIENT_G = Decimal("0.15")
MIN_BOTTLE_ML = 45

RECIPE = "\n".join(
    [
        "Black Opium-Inspired EdP 30.00g (20% w/w)",
        "Top 0.50g:",
        "Pink pepper CO2 0.30g",
        "Pear accord 10% EtOH 0.20g",
        "Heart 0.70g:",
        "Jasmine sambac abs 10% EtOH 0.40g",
        "Orange blossom abs 10% EtOH 0.30g",
        "Base 4.80g:",
        "Dark-roast black coffee CO2 2.15g",
        "Vanilla planifolia abs 1.30g",
        "Dark patchouli oil 0.70g",
        "Virginia cedar oil 0.65g",
        "95% perfumer's ethanol (SDA 40B, no rubbing/water) 24.00g",
        "1. Tare dry 50mL amber bottle (0.01g/200g+ scale); weigh Base->Heart->Top, new pipettes, tare 0.00g; cap, swirl 60s, no heat.",
        "2. Seal 6.00g conc.; macerate dark 15-20C 72h.",
        "3. Tare, add 24.00g ethanol, swirl. Cure dark 4wk/28d, swirl weekly; chill 24h, paper-filter wax haze; fill atomizer.",
        "4. No neat use; check supplier IFRA Cat. 4 (jasmine/orange blossom/pink pepper/naturals; patch test won't replace). Test 1 drop cured EdP inner forearm 24-48h delayed; wash/stop if irritated. Flammable: no heat/flame/eyes/kids.",
    ]
)

REQUIRED_TIER_NOTES: dict[str, tuple[str, ...]] = {
    "Top": ("pink pepper", "pear"),
    "Heart": ("jasmine", "orange blossom"),
    "Base": ("black coffee", "vanilla", "patchouli", "cedar"),
}

REQUIRED_NOTES = tuple(
    note for notes in REQUIRED_TIER_NOTES.values() for note in notes
)

_FORBIDDEN_SUBSTRINGS = ("**", "__", "`", "!=", "|")
_MD_HEADING_RE = re.compile(r"^#+ ")
_MD_BULLET_RE = re.compile(r"^[-*] ")
_MD_LINK_RE = re.compile(r"\[[^\]]+\]\([^)]+\)")

_HEADER_RE = re.compile(r"^Black Opium-Inspired EdP (\d+\.\d{2})g \((\d+)% w/w\)$")
_TIER_RE = re.compile(r"^(Top|Heart|Base) (\d+\.\d{2})g:$")
_WEIGHT_LINE_RE = re.compile(r"^(.+?) (\d+\.\d{2})g$")
_DILUTION_RE = re.compile(r"\b(\d+)% EtOH\b")
_ETHANOL_RE = re.compile(
    r"^95% perfumer's ethanol \(SDA 40B, no rubbing/water\) (\d+\.\d{2})g$"
)
_STEP_PREFIX_RE = re.compile(r"^([1-4])\.\s")
_BOTTLE_ML_RE = re.compile(r"\b(\d+)mL\b")
_CONCENTRATE_STEP_RE = re.compile(r"^2\.\s+Seal (\d+\.\d{2})g conc\.")
_ETHANOL_STEP_RE = re.compile(r"^3\.\s+Tare,\s+add (\d+\.\d{2})g ethanol\b")


def resolve_output_path(raw: str | None = None) -> Path:
    value = os.environ.get("OUTPUT_PATH", "") if raw is None else raw
    cleaned = value.strip()
    if not cleaned:
        return Path("/output/entry.txt")
    return Path(cleaned)


def _active_mass(name: str, mass: Decimal) -> Decimal:
    match = _DILUTION_RE.search(name)
    if match:
        return mass * Decimal(match.group(1)) / Decimal("100")
    return mass


def validate_entry(text: str) -> str:
    if not isinstance(text, str):
        raise TypeError("Entry must be a str")
    if not text or not text.strip():
        raise ValueError("Entry must not be empty or whitespace-only")
    if len(text) > MAX_ENTRY_CHARS:
        raise ValueError(f"Entry exceeds {MAX_ENTRY_CHARS} chars: {len(text)}")
    if "\r" in text or "\t" in text:
        raise ValueError("Entry must not contain CR or TAB")
    if text.startswith("\n") or text.endswith("\n"):
        raise ValueError("Entry must not have leading or trailing newline")

    crlf_len = len(text) + text.count("\n")
    if crlf_len > MAX_CRLF_CHARS:
        raise ValueError(
            f"Entry CRLF-simulated length exceeds {MAX_CRLF_CHARS}: {crlf_len}"
        )

    for idx, ch in enumerate(text):
        code = ord(ch)
        if ch != "\n" and not (32 <= code <= 126):
            raise ValueError(f"Invalid character code {code} at index {idx}")

    if len(text.encode("utf-8")) != len(text):
        raise ValueError("Entry must be pure 7-bit ASCII UTF-8")

    for token in _FORBIDDEN_SUBSTRINGS:
        if token in text:
            raise ValueError(f"Forbidden Markdown or code token: {token!r}")

    lines = text.split("\n")
    for line_no, line in enumerate(lines, start=1):
        if line == "":
            raise ValueError(f"Blank line at line {line_no}")
        if line.startswith(" "):
            raise ValueError(f"Leading space on line {line_no}")
        if line.endswith(" "):
            raise ValueError(f"Trailing space on line {line_no}")
        if _MD_HEADING_RE.search(line):
            raise ValueError(f"Markdown heading on line {line_no}")
        if _MD_BULLET_RE.search(line):
            raise ValueError(f"Markdown bullet on line {line_no}")
        if _MD_LINK_RE.search(line):
            raise ValueError(f"Markdown link on line {line_no}")

    header_match = _HEADER_RE.match(lines[0])
    if not header_match:
        raise ValueError("Invalid header line")
    batch_total = Decimal(header_match.group(1))
    declared_pct = Decimal(header_match.group(2))

    tiers: dict[str, Decimal] = {}
    tier_items: dict[str, list[tuple[str, Decimal]]] = {}
    current_tier: str | None = None
    ethanol_mass: Decimal | None = None
    step_lines: dict[int, str] = {}
    step_order: list[int] = []
    expected_tiers = ("Top", "Heart", "Base")

    for line in lines[1:]:
        tier_match = _TIER_RE.match(line)
        if tier_match:
            if ethanol_mass is not None or step_order:
                raise ValueError("Tier header appeared after ethanol or steps")
            tier_name = tier_match.group(1)
            if tier_name in tiers:
                raise ValueError(f"Duplicate tier: {tier_name}")
            tiers[tier_name] = Decimal(tier_match.group(2))
            tier_items[tier_name] = []
            current_tier = tier_name
            continue

        ethanol_match = _ETHANOL_RE.match(line)
        if ethanol_match:
            current_tier = None
            if tuple(tiers.keys()) != expected_tiers:
                raise ValueError("Ethanol line must appear after Top, Heart, Base")
            if step_order:
                raise ValueError("Ethanol line must appear before mixing steps")
            if ethanol_mass is not None:
                raise ValueError("Duplicate ethanol line")
            ethanol_mass = Decimal(ethanol_match.group(1))
            continue

        step_match = _STEP_PREFIX_RE.match(line)
        if step_match:
            current_tier = None
            if ethanol_mass is None:
                raise ValueError("Mixing steps must appear after ethanol line")
            step_num = int(step_match.group(1))
            if step_num in step_lines:
                raise ValueError(f"Duplicate step {step_num}")
            step_lines[step_num] = line
            step_order.append(step_num)
            continue

        if current_tier is not None:
            weight_match = _WEIGHT_LINE_RE.match(line)
            if not weight_match:
                raise ValueError(f"Invalid ingredient line under {current_tier}: {line}")
            name = weight_match.group(1)
            mass = Decimal(weight_match.group(2))
            tier_items[current_tier].append((name, mass))
            continue

        raise ValueError(f"Unexpected line: {line}")

    if tuple(tiers.keys()) != expected_tiers:
        raise ValueError(f"Tiers must appear in order {expected_tiers}")

    note_actives: dict[str, Decimal] = {}
    active_total = Decimal("0")

    for tier_name in expected_tiers:
        items = tier_items[tier_name]
        if not items:
            raise ValueError(f"Tier {tier_name} has no ingredients")
        prev_mass: Decimal | None = None
        subtotal = Decimal("0.00")
        tier_names_lower: list[str] = []
        for name, mass in items:
            if mass < MIN_INGREDIENT_G:
                raise ValueError(f"Ingredient below {MIN_INGREDIENT_G}g: {name} ({mass})")
            if prev_mass is not None and mass > prev_mass:
                raise ValueError(f"Tier {tier_name} ingredients not in descending order")
            prev_mass = mass
            subtotal += mass
            active = _active_mass(name, mass)
            active_total += active
            low_name = name.lower()
            tier_names_lower.append(low_name)
            for req_note in REQUIRED_TIER_NOTES[tier_name]:
                if req_note in low_name:
                    note_actives[req_note] = note_actives.get(req_note, Decimal("0")) + active
        if subtotal != tiers[tier_name]:
            raise ValueError(
                f"Tier {tier_name} sum {subtotal} does not match declared {tiers[tier_name]}"
            )
        for req_note in REQUIRED_TIER_NOTES[tier_name]:
            if not any(req_note in nm for nm in tier_names_lower):
                raise ValueError(f"Missing required note {req_note!r} in tier {tier_name}")

    if ethanol_mass is None:
        raise ValueError("Missing ethanol weight line")

    concentrate_sum = tiers["Top"] + tiers["Heart"] + tiers["Base"]
    if concentrate_sum + ethanol_mass != batch_total:
        raise ValueError(
            f"Concentrate ({concentrate_sum}) + ethanol ({ethanol_mass}) != batch ({batch_total})"
        )

    if concentrate_sum * Decimal("100") != batch_total * declared_pct:
        raise ValueError(
            f"Declared concentration {declared_pct}% does not match {concentrate_sum}/{batch_total}"
        )

    if batch_total <= Decimal("0") or active_total <= Decimal("0"):
        raise ValueError("Batch and active solids masses must be positive")
    if not (
        Decimal("15") * batch_total
        <= active_total * Decimal("100")
        <= Decimal("20") * batch_total
    ):
        raise ValueError(
            f"Active dissolved solids out of 15%-20% EdP range: {active_total}/{batch_total}"
        )

    coffee_act = note_actives["black coffee"]
    vanilla_act = note_actives["vanilla"]
    if vanilla_act <= Decimal("0") or coffee_act * Decimal("100") < vanilla_act * Decimal("150"):
        raise ValueError(
            f"Active coffee:vanilla ratio below 1.50: {coffee_act}/{vanilla_act}"
        )

    if (coffee_act + vanilla_act) * Decimal("100") < active_total * Decimal("60"):
        raise ValueError("Active coffee + vanilla below 60% of active solids")

    florals_pear_act = (
        note_actives["jasmine"] + note_actives["orange blossom"] + note_actives["pear"]
    )
    if florals_pear_act * Decimal("100") > active_total * Decimal("5"):
        raise ValueError("Active florals + pear exceed 5% of active solids")

    patchouli_act = note_actives["patchouli"]
    woods_act = patchouli_act + note_actives["cedar"]
    if not (
        Decimal("20") * active_total
        <= woods_act * Decimal("100")
        <= Decimal("30") * active_total
    ):
        raise ValueError("Active patchouli + cedar out of 20%-30% of active solids")

    if patchouli_act * Decimal("1000") > batch_total * Decimal("25"):
        raise ValueError("Active patchouli exceeds 2.5% of total EdP batch")

    if step_order != [1, 2, 3, 4]:
        raise ValueError(f"Mixing steps must appear in order [1, 2, 3, 4], got {step_order}")

    s1 = step_lines[1].lower()
    bottle_match = _BOTTLE_ML_RE.search(step_lines[1])
    if not bottle_match or int(bottle_match.group(1)) < MIN_BOTTLE_ML:
        raise ValueError(f"Step 1 requires bottle volume >= {MIN_BOTTLE_ML}mL")
    for tok in ("0.01g", "200g+", "scale", "base->heart->top", "no heat"):
        if tok not in s1:
            raise ValueError(f"Step 1 missing required token: {tok!r}")

    conc_step_match = _CONCENTRATE_STEP_RE.match(step_lines[2])
    if not conc_step_match or Decimal(conc_step_match.group(1)) != concentrate_sum:
        raise ValueError("Step 2 concentrate mass must match Top + Heart + Base")
    s2 = step_lines[2].lower()
    for tok in ("macerate", "15-20c", "72h"):
        if tok not in s2:
            raise ValueError(f"Step 2 missing required token: {tok!r}")

    eth_step_match = _ETHANOL_STEP_RE.match(step_lines[3])
    if not eth_step_match or Decimal(eth_step_match.group(1)) != ethanol_mass:
        raise ValueError("Step 3 ethanol mass must match declared ethanol line")
    s3 = step_lines[3].lower()
    for tok in ("cure", "4wk/28d", "chill 24h", "paper-filter", "atomizer"):
        if tok not in s3:
            raise ValueError(f"Step 3 missing required token: {tok!r}")

    s4 = step_lines[4].lower()
    for tok in (
        "no neat",
        "supplier ifra cat. 4",
        "jasmine",
        "orange blossom",
        "pink pepper",
        "naturals",
        "patch test",
        "won't replace",
        "inner forearm",
        "24-48h",
        "delayed",
        "flammable",
    ):
        if tok not in s4:
            raise ValueError(f"Step 4 missing required token: {tok!r}")

    return text


def main() -> int:
    validated = validate_entry(RECIPE)
    out = resolve_output_path()
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(validated.encode("utf-8"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
