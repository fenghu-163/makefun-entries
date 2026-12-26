"""Emit the single-line entry to OUTPUT_PATH."""

import os
from pathlib import Path

MAX_ENTRY_CHARS = 140
MAX_ENTRY_BYTES = 140
DEFAULT_OUTPUT_PATH = Path("/output/entry.txt")
ENTRY = (
    "Your typing dots blinked and stopped just to take roll call, "
    "and I held my laptop lid half-shut for forty-five minutes of Friday."
)


def resolve_output_path(raw: str | None = None) -> Path:
    """Resolve OUTPUT_PATH, falling back to DEFAULT_OUTPUT_PATH when unset or blank."""
    candidate = os.environ.get("OUTPUT_PATH") if raw is None else raw
    cleaned = (candidate or "").strip()
    return DEFAULT_OUTPUT_PATH if not cleaned else Path(cleaned)


def validate_entry(text: str) -> str:
    """Validate format, bounds, punctuation, and subject tokens for the entry."""
    if not isinstance(text, str):
        raise ValueError("Entry must be a string")
    if "\r" in text or "\n" in text:
        raise ValueError("Entry must be a single line")
    if not text or not text.strip():
        raise ValueError("Entry must not be empty or whitespace-only")
    if text != text.strip():
        raise ValueError("Entry must not have leading or trailing whitespace")
    if not all(32 <= ord(ch) <= 126 for ch in text):
        raise ValueError("Entry must contain only printable 7-bit ASCII characters")
    encoded = text.encode("utf-8")
    if not (1 <= len(text) <= MAX_ENTRY_CHARS):
        raise ValueError(f"Entry length {len(text)} out of range 1..{MAX_ENTRY_CHARS}")
    if not (1 <= len(encoded) <= MAX_ENTRY_BYTES):
        raise ValueError(f"Entry UTF-8 byte length {len(encoded)} out of range 1..{MAX_ENTRY_BYTES}")
    if text[0] in {'"', "'"} or text[-1] in {'"', "'"}:
        raise ValueError("Entry must not start or end with quote characters")
    if "  " in text:
        raise ValueError("Entry must not contain consecutive spaces")
    if text[-1] not in {".", "!", "?"}:
        raise ValueError("Entry must end with terminal punctuation")
    lowered = text.lower()
    if "typing" not in lowered or "dots" not in lowered:
        raise ValueError("Entry must mention both 'typing' and 'dots'")
    return text


def main() -> int:
    """Validate and write the entry as UTF-8 bytes without a trailing newline."""
    payload = validate_entry(ENTRY)
    out_path = resolve_output_path()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(payload.encode("utf-8"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
