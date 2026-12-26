import os
import re
from pathlib import Path

MAX_ENTRY_CHARS = 140
SUBJECT_PATTERN = re.compile(r"(?<!\d)12(?:%| percent\b)", re.IGNORECASE)
ENTRY = "I played dead at 12% on the parking app; the meter maid bought me off for 12% of your fine."


def validate_entry(line: str) -> str:
    if not isinstance(line, str):
        raise ValueError("Entry must be a string.")
    if not line or not line.strip():
        raise ValueError("Entry must not be empty or whitespace-only.")
    if line != line.strip():
        raise ValueError("Entry must not have leading or trailing whitespace.")
    if not all(32 <= ord(ch) <= 126 for ch in line):
        raise ValueError("Entry must contain only printable 7-bit ASCII characters.")
    if not (1 <= len(line) <= MAX_ENTRY_CHARS):
        raise ValueError(f"Entry length must be between 1 and {MAX_ENTRY_CHARS} characters.")
    if not (1 <= len(line.encode("utf-8")) <= MAX_ENTRY_CHARS):
        raise ValueError(f"Entry UTF-8 byte length must be between 1 and {MAX_ENTRY_CHARS} bytes.")
    if line[0] in ('"', "'") or line[-1] in ('"', "'"):
        raise ValueError("Entry must not be wrapped in outer quotes.")
    if not SUBJECT_PATTERN.search(line):
        raise ValueError("Entry must explicitly mention '12%' or '12 percent'.")
    return line


def resolve_output_path() -> Path:
    return Path((os.environ.get("OUTPUT_PATH") or "").strip() or "/output/entry.txt")


def main() -> None:
    validated = validate_entry(ENTRY)
    output_path = resolve_output_path()
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_bytes(validated.encode("utf-8"))


if __name__ == "__main__":
    main()
