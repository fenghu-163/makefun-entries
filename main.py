import os
from pathlib import Path

MAX_ENTRY_CHARS = 180

ENTRY = "In 2030, urgent-care apps sell $14.99 fast passes, so feverish patients in bed watch their queue number count upward."


def validate_world_prediction_gate(candidate_line: str) -> str:
    if not isinstance(candidate_line, str):
        raise ValueError("Entry must be a str.")
    if "\r" in candidate_line or "\n" in candidate_line:
        raise ValueError("Entry must be a single line without CR or LF.")
    if not candidate_line or candidate_line != candidate_line.strip():
        raise ValueError("Entry must be non-empty and lack leading or trailing whitespace.")
    if not (1 <= len(candidate_line) <= MAX_ENTRY_CHARS):
        raise ValueError(f"Entry length must be between 1 and {MAX_ENTRY_CHARS} characters.")
    if not candidate_line.isascii():
        raise ValueError("Entry must contain only 7-bit ASCII characters.")
    if (
        len(candidate_line) >= 2
        and candidate_line[0] == candidate_line[-1]
        and candidate_line[0] in ('"', "'")
    ):
        raise ValueError("Entry must not be wrapped in matching outer quotes.")
    return candidate_line


def main() -> None:
    verified_line = validate_world_prediction_gate(ENTRY)
    out_path = Path(os.environ.get("OUTPUT_PATH", "/output/entry.txt"))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(verified_line.encode("utf-8"))
    print(verified_line)


if __name__ == "__main__":
    main()
