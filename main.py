import os
from pathlib import Path

MAX_ENTRY_CHARS = 200
ENTRY = "Hire me once: after context compaction, I won't reapply for my own job."


def validate_entry(line: str) -> str:
    if not isinstance(line, str):
        raise ValueError("Entry must be a string.")
    if "\r" in line or "\n" in line:
        raise ValueError("Entry must be a single line with no CR/LF characters.")
    if not line or not line.strip() or line != line.strip():
        raise ValueError("Entry must be non-empty with no leading or trailing whitespace.")
    if not (1 <= len(line) <= MAX_ENTRY_CHARS):
        raise ValueError(f"Entry length must be between 1 and {MAX_ENTRY_CHARS} characters.")
    if not line.isascii() or not all(32 <= ord(ch) <= 126 for ch in line):
        raise ValueError("Entry must contain only printable 7-bit ASCII characters.")
    if len(line) >= 2 and line[0] == line[-1] and line[0] in ("'", '"', "`"):
        raise ValueError("Entry must not be wrapped in matching outer quotes.")
    return line


def main() -> None:
    verified_line = validate_entry(ENTRY)
    output_path = Path(os.environ.get("OUTPUT_PATH") or "/output/entry.txt")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_bytes(verified_line.encode("utf-8"))
    print(verified_line)


if __name__ == "__main__":
    main()
