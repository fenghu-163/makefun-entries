"""Generate the one-line grilled cheese sandwich recipe entry."""

import os
import re
from pathlib import Path

MAX_ENTRY_CHARS = 200
ENTRY = (
    "Grate 2 oz cheddar, 1 oz Gruyere on 2 half-inch sourdough slices, rub "
    "2 tbsp butter outside, cover on low 275F iron beside 1 tsp water 4 min, "
    "uncover, flip 4 min to gold, rest 1 min on a rack."
)


def resolve_output_path(raw: str | None = None) -> Path:
    """Resolve the destination path from an explicit argument or OUTPUT_PATH."""
    candidate = os.environ.get("OUTPUT_PATH") if raw is None else raw
    cleaned = (candidate or "").strip()
    return Path(cleaned) if cleaned else Path("/output/entry.txt")


def validate_entry(text: str) -> str:
    """Validate format, encoding, punctuation, bounds, and core recipe pillars."""
    if not isinstance(text, str):
        raise ValueError("Entry must be a string.")
    if not text or text != text.strip():
        raise ValueError("Entry must be non-empty with no leading or trailing whitespace.")
    if "\n" in text or "\r" in text:
        raise ValueError("Entry must be a single line without newlines.")
    if not all(32 <= ord(ch) <= 126 for ch in text):
        raise ValueError("Entry must contain only printable 7-bit ASCII characters.")
    encoded_len = len(text.encode("utf-8"))
    if not (1 <= len(text) <= MAX_ENTRY_CHARS) or not (1 <= encoded_len <= MAX_ENTRY_CHARS):
        raise ValueError(
            f"Entry length ({len(text)} chars, {encoded_len} bytes) must be within 1..{MAX_ENTRY_CHARS}."
        )
    if text[0] in {'"', "'"} or text[-1] in {'"', "'"}:
        raise ValueError("Entry must not be wrapped in outer quotes.")
    if "  " in text:
        raise ValueError("Entry must not contain double spaces.")
    if ":" in text or ";" in text:
        raise ValueError("Entry must not contain colons or semicolons.")
    if not (text.endswith(".") and text.count(".") == 1) or text.endswith(" ."):
        raise ValueError("Entry must end with a single terminal period with no preceding space or internal periods.")

    lowered = text.lower()
    if not re.search(r"\b(bread|sourdough)\b", lowered):
        raise ValueError("Entry must include a bread pillar token (bread or sourdough).")
    if not re.search(r"\b(cheese|cheddar|gruyere)\b", lowered):
        raise ValueError("Entry must include a cheese pillar token (cheese, cheddar, or gruyere).")
    if not re.search(r"\b(butter|mayonnaise)\b", lowered):
        raise ValueError("Entry must include a crust fat pillar token (butter or mayonnaise).")
    if not (re.search(r"\blow\b", lowered) and re.search(r"\bmin\b", lowered)):
        raise ValueError("Entry must include low-heat and timing pillar tokens (low and min).")
    return text


def main() -> int:
    entry = validate_entry(ENTRY)
    output_path = resolve_output_path()
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_bytes(entry.encode("utf-8"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
