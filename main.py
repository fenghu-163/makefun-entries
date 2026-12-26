"""Deterministic single-line entry writer."""

import os
import re
from pathlib import Path

MAX_ENTRY_CHARS = 180
MAX_ENTRY_BYTES = 180
DEFAULT_OUTPUT_PATH = Path("/output/entry.txt")
ENTRY = "Thank you for the steady hand that left two drops sizzling in the pot so it wasn't technically empty; enjoy your four-minute sabbatical."

_TWO_DROPS_RE = re.compile(r"\btwo drops\b", re.IGNORECASE)
_VESSEL_RE = re.compile(r"\b(?:pot|carafe|coffee)\b", re.IGNORECASE)
_UNSET = object()


def resolve_output_path(env_val: object = _UNSET) -> Path:
    """Resolve output path from explicit value or OUTPUT_PATH environment variable."""
    raw = os.environ.get("OUTPUT_PATH") if env_val is _UNSET else env_val
    if raw is None:
        return DEFAULT_OUTPUT_PATH
    if not isinstance(raw, str):
        raise ValueError("Output path must be a string or None.")
    cleaned = raw.strip()
    return Path(cleaned) if cleaned else DEFAULT_OUTPUT_PATH


def validate_entry(line: str) -> str:
    """Validate single-line printable 7-bit ASCII, formatting, and subject invariants."""
    if not isinstance(line, str):
        raise ValueError("Entry must be a string.")
    if "\r" in line or "\n" in line or "\t" in line:
        raise ValueError("Entry must not contain CR, LF, or tab characters.")
    if not line.strip():
        raise ValueError("Entry must not be empty or whitespace-only.")
    if line != line.strip():
        raise ValueError("Entry must not contain leading or trailing whitespace.")
    if "  " in line:
        raise ValueError("Entry must not contain consecutive spaces.")
    if len(line) >= 2 and line[0] == line[-1] and line[0] in ('"', "'"):
        raise ValueError("Entry must not be wrapped in matching outer quotes.")
    if not all(32 <= ord(ch) <= 126 for ch in line):
        raise ValueError("Entry must contain only printable 7-bit ASCII characters.")
    encoded = line.encode("utf-8")
    if not (1 <= len(line) <= MAX_ENTRY_CHARS):
        raise ValueError(f"Entry character count must be between 1 and {MAX_ENTRY_CHARS}.")
    if not (1 <= len(encoded) <= MAX_ENTRY_BYTES):
        raise ValueError(f"Entry UTF-8 byte count must be between 1 and {MAX_ENTRY_BYTES}.")
    if _TWO_DROPS_RE.search(line) is None:
        raise ValueError("Entry must explicitly mention 'two drops'.")
    if _VESSEL_RE.search(line) is None:
        raise ValueError("Entry must explicitly mention 'pot', 'carafe', or 'coffee'.")
    return line


def main() -> int:
    """Validate ENTRY and write exact UTF-8 bytes to resolved OUTPUT_PATH."""
    validated = validate_entry(ENTRY)
    output_path = resolve_output_path()
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_bytes(validated.encode("utf-8"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
