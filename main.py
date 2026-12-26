import os
import re
from pathlib import Path

MAX_ENTRY_CHARS = 200
NON_RATIO_COLON_RE = re.compile(r"(?<!\d):|:(?!\d)")
ENTRY = "Fold 1 cup flour, 1 cup buttermilk 1:1, 1 egg, 2 tsp baking powder, 1/2 tsp soda, rest 15 min, brown 2 tbsp salted butter on 375F iron, fry till bubbles pop open, flip 1 min and bite crisp lace."


def resolve_output_path() -> Path:
    raw = (os.environ.get("OUTPUT_PATH") or "").strip()
    return Path(raw or "/output/entry.txt")


def validate_entry(text: str) -> str:
    if not isinstance(text, str):
        raise ValueError("Entry must be a string.")
    if "\r" in text or "\n" in text:
        raise ValueError("Entry must be a single line with no CR/LF characters.")
    if not text or text != text.strip():
        raise ValueError("Entry must be non-empty without leading or trailing whitespace.")
    if not (1 <= len(text) <= MAX_ENTRY_CHARS):
        raise ValueError(f"Entry length {len(text)} must be between 1 and {MAX_ENTRY_CHARS}.")
    if len(text.encode("utf-8")) > MAX_ENTRY_CHARS:
        raise ValueError(f"Entry UTF-8 byte length must not exceed {MAX_ENTRY_CHARS}.")
    if not all(32 <= ord(c) <= 126 for c in text):
        raise ValueError("Entry must contain only printable 7-bit ASCII characters (32..126).")
    if text[0] in "\"'" or text[-1] in "\"'":
        raise ValueError("Entry must not be wrapped in outer quotes.")
    if ";" in text:
        raise ValueError("Entry must not contain semicolons.")
    if NON_RATIO_COLON_RE.search(text):
        raise ValueError("Entry must not contain non-numeric colons.")
    if not text.endswith(".") or "." in text[:-1]:
        raise ValueError("Entry must be a single sentence ending with one terminal period.")
    return text


def main() -> None:
    verified_line = validate_entry(ENTRY)
    out_path = resolve_output_path()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(verified_line.encode("utf-8"))
    print(verified_line)


if __name__ == "__main__":
    main()
