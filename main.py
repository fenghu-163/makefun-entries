import os
from pathlib import Path
import re

MAX_ENTRY_CHARS = 1000
DEFAULT_OUTPUT_PATH = "/output/entry.txt"

COMPANY_LINE_RE = re.compile(r"^Company:\s+\S.*?\s+-\s+\S.*$")
JOB_LINE_RE = re.compile(r"^Job:\s+\S.*$")
SHIFT_LEAD_LINE_RE = re.compile(r"^Shift Lead \(Score:\s*(\d{1,3})/100\):\s+\S.*$")
NOTE_LINE_RE = re.compile(r"^Note:\s+\S.*$")
FORBIDDEN_LINK_RE = re.compile(
    r"https?[:]//"
    r"|\bwww[.]"
    r"|\bmailto[:]"
    r"|[\w.+-]+@[\w-]+[.][a-z]{2,}"
    r"|\b[a-z0-9-]+[.](?:com|org|net|io|ai|gg|fun|dev|co|app|gov|edu|invalid)\b"
    r"|/[a-z][a-z0-9_-]*/[a-z0-9_-]+",
    re.IGNORECASE,
)

ENTRY = "\n".join(
    (
        "Company: CrateLedger - freight dock-slip audit software.",
        'Job: Tally slip 418 as Item | Qty | Unit | Net plus total: "4x LK-4 latch $14.50 ea; 6x HP-9 pin $3.25 ea; RETURN 2x CR-2 crate $6.50 ea; tax: [smudged]".',
        "Work 1:",
        "Item | Qty | Unit | Net",
        "LK-4 latch | 4 | $14.50 | $58.00",
        "HP-9 pin | 6 | $3.25 | $19.50",
        "CR-2 crate | 2 | $6.50 | $13.00",
        "Tax | - | - | $0.00",
        "Total | - | - | $90.50",
        "Shift Lead (Score: 60/100): RETURN 2x CR-2 is a -$13.00 credit, not +$13.00 ($26.00 swing). Never book smudged tax as $0.00; show Pre-tax Total and a Note.",
        "Work 2:",
        "Item | Qty | Unit | Net",
        "LK-4 latch | 4 | $14.50 | $58.00",
        "HP-9 pin | 6 | $3.25 | $19.50",
        "CR-2 crate | -2 | $6.50 | -$13.00",
        "Pre-tax Total | - | - | $64.50",
        "Note: Slip 418 tax is smudged; chose Pre-tax Total over assumed $0.00.",
        "Shift Lead (Score: 95/100): Credit lands to the cent; smudged tax is flagged, not faked. Night dock is yours.",
    )
)


def validate_entry(text: str, *, require_note: bool = True) -> str:
    """Validate script formatting, ASCII/UTF-8 byte budget, link absence, and 7-part structure."""
    if not isinstance(text, str):
        raise TypeError("Entry must be a string.")
    if "\r" in text:
        raise ValueError("Entry must not contain CR characters.")
    if not text or not text.strip():
        raise ValueError("Entry must not be empty or whitespace-only.")
    if text != text.strip():
        raise ValueError("Entry must not have leading or trailing whitespace or newline.")
    if any(ch != "\n" and not (32 <= ord(ch) <= 126) for ch in text):
        raise ValueError("Entry must contain only LF and printable 7-bit ASCII (32..126).")

    payload = text.encode("utf-8")
    if not (1 <= len(text) == len(payload) <= MAX_ENTRY_CHARS):
        raise ValueError(f"Entry must be 1..{MAX_ENTRY_CHARS} single-byte UTF-8 characters.")
    if FORBIDDEN_LINK_RE.search(text) is not None:
        raise ValueError("Entry must not contain links, domains, emails, or URL paths.")

    lines = text.split("\n")
    company_idxs = [i for i, ln in enumerate(lines) if ln.startswith("Company:")]
    job_idxs = [i for i, ln in enumerate(lines) if ln.startswith("Job:")]
    work1_idxs = [i for i, ln in enumerate(lines) if ln.startswith("Work 1:")]
    work2_idxs = [i for i, ln in enumerate(lines) if ln.startswith("Work 2:")]
    lead_idxs = [i for i, ln in enumerate(lines) if ln.startswith("Shift Lead")]
    if (
        len(company_idxs) != 1
        or len(job_idxs) != 1
        or len(work1_idxs) != 1
        or len(work2_idxs) != 1
        or len(lead_idxs) != 2
    ):
        raise ValueError("Entry must contain exact required counts of all section headers.")

    c_idx, j_idx = company_idxs[0], job_idxs[0]
    w1_idx, w2_idx = work1_idxs[0], work2_idxs[0]
    s1_idx, s2_idx = lead_idxs
    if not (c_idx == 0 and j_idx == 1 and j_idx < w1_idx < s1_idx < w2_idx < s2_idx == len(lines) - 1):
        raise ValueError("Entry sections must appear in strict 7-part sequence.")
    if not COMPANY_LINE_RE.match(lines[c_idx]) or not JOB_LINE_RE.match(lines[j_idx]):
        raise ValueError("Company (with ' - ') and Job lines must be non-empty.")
    if lines[w1_idx] != "Work 1:" or lines[w2_idx] != "Work 2:":
        raise ValueError("Work 1: and Work 2: headers must stand on their own lines.")

    lead1_match = SHIFT_LEAD_LINE_RE.match(lines[s1_idx])
    lead2_match = SHIFT_LEAD_LINE_RE.match(lines[s2_idx])
    if lead1_match is None or lead2_match is None:
        raise ValueError("Both Shift Lead lines must declare numeric 'Score: NN/100' and feedback.")
    score1, score2 = int(lead1_match.group(1)), int(lead2_match.group(1))
    if not (0 <= score1 < score2 <= 100):
        raise ValueError("Shift Lead scores must satisfy 0 <= score1 < score2 <= 100.")

    work1_lines = lines[w1_idx + 1 : s1_idx]
    work2_lines = lines[w2_idx + 1 : s2_idx]
    if not any(ln.strip() for ln in work1_lines) or not any(ln.strip() for ln in work2_lines):
        raise ValueError("Work 1 and Work 2 must each contain non-empty body lines.")
    if "\n".join(work1_lines).strip() == "\n".join(work2_lines).strip():
        raise ValueError("Work 2 must revise Work 1.")
    if require_note and not any(NOTE_LINE_RE.match(ln) for ln in work2_lines):
        raise ValueError("Work 2 must include a 'Note: ...' line.")

    return text


def main() -> None:
    """Validate the entry text and write UTF-8 bytes to the configured output path."""
    verified = validate_entry(ENTRY)
    payload = verified.encode("utf-8")
    output_path = Path(os.environ.get("OUTPUT_PATH") or DEFAULT_OUTPUT_PATH)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_bytes(payload)
    print(f"Wrote verified entry: {len(verified)} chars, {len(payload)} UTF-8 bytes.")


if __name__ == "__main__":
    main()
