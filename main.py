import os
from pathlib import Path

ENTRY = "You wedged me behind the air fryer until my dial hit 7, so I burned your toast black; let your golden child scrape it."


MAX_ENTRY_CHARS = 160


def validate_toaster_excuse_gate(candidate_line: str) -> str:
    if not candidate_line or not candidate_line.strip():
        raise ValueError("Toaster excuse entry cannot be empty or whitespace only.")
    if "\n" in candidate_line or "\r" in candidate_line:
        raise ValueError("Toaster excuse entry must be strictly a single line.")
    if len(candidate_line) > MAX_ENTRY_CHARS:
        raise ValueError(f"Toaster excuse exceeds {MAX_ENTRY_CHARS} characters: {len(candidate_line)}")
    if (candidate_line[0] == '"' and candidate_line[-1] == '"') or (
        candidate_line[0] == "'" and candidate_line[-1] == "'"
    ):
        raise ValueError("Toaster excuse entry must not wrap the entire line in quotes.")
    return candidate_line


def main() -> None:
    verified_line = validate_toaster_excuse_gate(ENTRY)
    output_path = Path(os.environ.get("OUTPUT_PATH", "/output/entry.txt"))
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(verified_line, encoding="utf-8")
    print(verified_line)


if __name__ == "__main__":
    main()
