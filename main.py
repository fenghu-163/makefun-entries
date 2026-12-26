"""Single-sentence entry generator for the deceased houseplant program/v1 task."""

import os
import re
from pathlib import Path

MAX_ENTRY_CHARS = 200
MAX_ENTRY_BYTES = 200
DEFAULT_OUTPUT_PATH = "/output/entry.txt"
ENTRY = "You left my blinds shut on your holiday, so I died but spared one green decoy frond to keep you misting a fern corpse all month."

_URL_RE = re.compile(r"(?:https?://|www\.)", re.IGNORECASE)
_HANDLE_RE = re.compile(r"(?:^|\s)@\w+")
_HOLIDAY_RE = re.compile(r"\b(?:holiday|vacation)\b", re.IGNORECASE)
_FIRST_PERSON_RE = re.compile(r"\b(?:I|my|me|mine|myself)\b", re.IGNORECASE)
_OWNER_VOICE_RE = re.compile(r"\b(?:you|your|yours)\b", re.IGNORECASE)
_DYING_CUE_RE = re.compile(r"\b(?:die|died|dying|dead|corpse)\b", re.IGNORECASE)
_PLANT_CUE_RE = re.compile(
    r"\b(?:fern|frond|fronds|leaf|leaves|root|roots|soil|pot|stem|blinds|water|misting|monstera|ficus)\b",
    re.IGNORECASE,
)


def resolve_output_path(raw: str | None = None) -> Path:
    """Resolve destination path from raw argument, OUTPUT_PATH, or container default."""
    if raw is not None and not isinstance(raw, str):
        raise TypeError("Output path override must be a str or None.")
    source = os.environ.get("OUTPUT_PATH") if raw is None else raw
    cleaned = (source or "").strip()
    return Path(cleaned or DEFAULT_OUTPUT_PATH)


def validate_entry(line: str) -> str:
    """Validate single-sentence printable 7-bit ASCII, byte cap, hygiene, and domain rules."""
    if not isinstance(line, str):
        raise TypeError("Entry must be a str.")
    if any(ch in line for ch in ("\r", "\n", "\t")):
        raise ValueError("Entry must not contain CR, LF, or TAB characters.")
    if not all(32 <= ord(ch) <= 126 for ch in line):
        raise ValueError("Entry must contain only printable 7-bit ASCII characters.")
    if not (1 <= len(line) <= MAX_ENTRY_CHARS):
        raise ValueError(f"Entry length must be between 1 and {MAX_ENTRY_CHARS} characters.")
    encoded = line.encode("utf-8")
    if not (1 <= len(encoded) <= MAX_ENTRY_BYTES):
        raise ValueError(f"Entry UTF-8 size must be between 1 and {MAX_ENTRY_BYTES} bytes.")
    if line != line.strip(" ") or not line.strip(" "):
        raise ValueError("Entry must not be blank or have leading or trailing spaces.")
    if "  " in line:
        raise ValueError("Entry must not contain consecutive spaces.")
    if line.startswith(('"', "'")) or line.endswith(('"', "'")):
        raise ValueError("Entry must not be wrapped in outer single or double quotes.")
    if _URL_RE.search(line) or "@" in line or _HANDLE_RE.search(line):
        raise ValueError("Entry must not contain URLs or @handles.")
    if not line.endswith("."):
        raise ValueError("Entry must end with a period.")
    if any(ch in line[:-1] for ch in (".", "!", "?", ";")):
        raise ValueError("Entry must not contain internal sentence-ending punctuation.")
    if not _HOLIDAY_RE.search(line):
        raise ValueError("Entry must explicitly reference the owner's holiday or vacation.")
    if not (_FIRST_PERSON_RE.search(line) and _OWNER_VOICE_RE.search(line)):
        raise ValueError("Entry must speak in first-person plant voice directly to the owner.")
    if not _DYING_CUE_RE.search(line):
        raise ValueError("Entry must explicitly reference dying or death.")
    if not _PLANT_CUE_RE.search(line):
        raise ValueError("Entry must explicitly reference plant anatomy or care.")
    return line


def main() -> None:
    """Validate ENTRY and write exact UTF-8 bytes without a trailing newline."""
    validated = validate_entry(ENTRY)
    output_path = resolve_output_path()
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_bytes(validated.encode("utf-8"))


if __name__ == "__main__":
    main()
