"""Single-line ramen recipe generator and validator."""

import os
from pathlib import Path

MAX_ENTRY_CHARS = 200

ENTRY = "Simmer chicken and kombu 20 min, blister miso tare in dry cast iron, hiss in the broth, and flood alkaline ramen boiled 90 sec, scallions, and a 6-min egg as smoky steam fogs your glasses."


def validate_entry(text: str) -> str:
    """Validate all v2 single-line printable-ASCII declarative sentence gate invariants."""
    if not isinstance(text, str):
        raise ValueError("Entry must be a string.")
    if "\n" in text or "\r" in text:
        raise ValueError("Entry must not contain newline or carriage return characters.")
    if not bool(text.strip()):
        raise ValueError("Entry must not be empty or whitespace-only.")
    if text != text.strip():
        raise ValueError("Entry must not have leading or trailing whitespace.")
    if not all(32 <= ord(ch) <= 126 for ch in text):
        raise ValueError("Entry must contain printable 7-bit ASCII characters (32..126) only.")
    if not (1 <= len(text) <= MAX_ENTRY_CHARS):
        raise ValueError(
            f"Entry length must be between 1 and {MAX_ENTRY_CHARS} characters; got {len(text)}."
        )
    encoded = text.encode("utf-8")
    if not (1 <= len(encoded) <= MAX_ENTRY_CHARS):
        raise ValueError(
            f"Entry UTF-8 byte length must be between 1 and {MAX_ENTRY_CHARS}; got {len(encoded)}."
        )
    if text[0] in ("'", '"', "`") or text[-1] in ("'", '"', "`"):
        raise ValueError("Entry must not start or end with quote characters.")
    if ":" in text or ";" in text:
        raise ValueError("Entry must not contain colons or semicolons.")
    if "?" in text or "!" in text:
        raise ValueError("Entry must be a declarative sentence without '?' or '!'.")
    if not text.endswith("."):
        raise ValueError("Entry must end with a single terminal period '.'.")
    if "." in text[:-1]:
        raise ValueError("Entry must be a single sentence without internal periods.")
    return text


def main() -> None:
    """Validate ENTRY and write exact UTF-8 bytes without a trailing newline."""
    verified_line = validate_entry(ENTRY)
    out_path = Path((os.environ.get("OUTPUT_PATH") or "").strip() or "/output/entry.txt")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(verified_line.encode("utf-8"))
    print(verified_line)


if __name__ == "__main__":
    main()
