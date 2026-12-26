import os
import re
from pathlib import Path

MAX_ENTRY_CHARS = 240
FIRST_PERSON_RE = re.compile(r"\b(?:I|I'm|I'll|I've|I'd|my|me|myself)\b")
ENTRY = "Just put the other sock on, get off the edge of the bed, and get through today, because tonight I'll charge my phone across the room and be asleep by ten."


def resolve_output_path() -> Path:
    raw = (os.environ.get("OUTPUT_PATH") or "").strip()
    return Path(raw) if raw else Path("/output/entry.txt")


def validate_entry(line: str) -> str:
    if not isinstance(line, str):
        raise ValueError("entry must be a string")
    if any(ch in line for ch in ("\r", "\n", "\t")):
        raise ValueError("entry must be a single line without tabs")
    if not line or line != line.strip():
        raise ValueError("entry must be non-empty without leading or trailing whitespace")
    encoded = line.encode("utf-8")
    if not (1 <= len(line) <= MAX_ENTRY_CHARS) or not (1 <= len(encoded) <= MAX_ENTRY_CHARS):
        raise ValueError("entry must be 1..240 chars and UTF-8 bytes")
    if not all(32 <= ord(ch) <= 126 for ch in line):
        raise ValueError("entry must contain only printable 7-bit ASCII")
    if line[0] in ('"', "'") or line[-1] in ('"', "'"):
        raise ValueError("entry must not have outer wrapping quotes")
    if "  " in line:
        raise ValueError("entry must not contain consecutive spaces")
    if not line.endswith("."):
        raise ValueError("entry must end with a single period")
    body = line[:-1]
    if not body or any(ch in body for ch in (".", "!", "?", ";")) or "--" in line:
        raise ValueError("entry must be strictly one sentence without internal sentence punctuation, semicolons, or double dashes")
    if FIRST_PERSON_RE.search(line) is None:
        raise ValueError("entry must contain a first-person morning speaker token")
    return line


def main() -> None:
    validated = validate_entry(ENTRY)
    out_path = resolve_output_path()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(validated.encode("utf-8"))


if __name__ == "__main__":
    main()
