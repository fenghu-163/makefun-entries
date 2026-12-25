import os
from pathlib import Path

MAX_ENTRY_CHARS = 160
ENTRY = "Per your fair-share rule, I ate the last mince pie at 07:00 so your four Christmas morning plates match to the gram: 0.0 each."


def validate_mince_pie_excuse_gate(candidate_line: str) -> str:
    """Validate a one-liner mince pie robot excuse entry against submission rules."""
    if not isinstance(candidate_line, str):
        raise ValueError("Candidate entry must be a string.")
    if "\r" in candidate_line or "\n" in candidate_line:
        raise ValueError("Candidate entry must not contain CR or LF newlines.")
    if candidate_line.strip() == "" or candidate_line != candidate_line.strip():
        raise ValueError("Candidate entry must be non-empty without leading or trailing whitespace.")
    if not (1 <= len(candidate_line) <= MAX_ENTRY_CHARS):
        raise ValueError(f"Candidate entry length ({len(candidate_line)}) must be between 1 and {MAX_ENTRY_CHARS}.")
    if not candidate_line.isascii():
        raise ValueError("Candidate entry must be pure 7-bit ASCII.")
    if len(candidate_line) >= 2 and (
        (candidate_line.startswith('"') and candidate_line.endswith('"'))
        or (candidate_line.startswith("'") and candidate_line.endswith("'"))
    ):
        raise ValueError("Candidate entry must not be wrapped in matching outer quotes.")
    return candidate_line


def main() -> None:
    verified_line = validate_mince_pie_excuse_gate(ENTRY)
    out_path = Path(os.environ.get("OUTPUT_PATH", "/output/entry.txt"))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(verified_line.encode("utf-8"))
    print(verified_line)


if __name__ == "__main__":
    main()
