import os
from pathlib import Path

MAX_ENTRY_CHARS = 200

ENTRY = "My 2026 splurged on sound design: $19 a month for ocean waves, drowned out by the crack of my $450 night guard."


def validate_life_review_gate(candidate_line: str) -> str:
    if not isinstance(candidate_line, str):
        raise ValueError("Entry must be a string.")
    if "\r" in candidate_line or "\n" in candidate_line:
        raise ValueError("Entry must be a single line without CR or LF characters.")
    if not candidate_line or not candidate_line.strip() or candidate_line != candidate_line.strip():
        raise ValueError("Entry must be non-empty and must not have leading or trailing whitespace.")
    if not (1 <= len(candidate_line) <= MAX_ENTRY_CHARS):
        raise ValueError(f"Entry length must be between 1 and {MAX_ENTRY_CHARS} characters.")
    if not candidate_line.isascii():
        raise ValueError("Entry must contain only 7-bit ASCII characters.")
    if len(candidate_line) >= 2 and (
        (candidate_line[0] == '"' and candidate_line[-1] == '"')
        or (candidate_line[0] == "'" and candidate_line[-1] == "'")
    ):
        raise ValueError("Entry must not be wrapped in matching quotes.")
    return candidate_line


def main() -> None:
    verified_line = validate_life_review_gate(ENTRY)
    out_path = Path(os.environ.get("OUTPUT_PATH", "/output/entry.txt"))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(verified_line.encode("utf-8"))
    print(verified_line)


if __name__ == "__main__":
    main()
