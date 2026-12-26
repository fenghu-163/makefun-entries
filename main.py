# SPDX-License-Identifier: MIT
"""Deterministic single-line entry generator for the empty coffee cup prompt."""

import os
import re
from pathlib import Path

MAX_ENTRY_CHARS = 160
MAX_ENTRY_BYTES = 160
DEFAULT_OUTPUT_PATH = Path("/output/entry.txt")
THREE_PM_RE = re.compile(r"(?<!\d)3(?::00)?\s*pm\b", re.IGNORECASE)
ENTRY = "3 PM. I'm empty, so you parked a chewed Bic pen in my noon coffee crust. Refill me or self-storage starts at $40/month."


def resolve_output_path(raw: str | None = None) -> Path:
    """Resolve OUTPUT_PATH string to a Path, falling back to DEFAULT_OUTPUT_PATH."""
    candidate = (raw or "").strip()
    return Path(candidate) if candidate else DEFAULT_OUTPUT_PATH


def validate_entry(line: str) -> str:
    """Validate that an entry satisfies all single-line ASCII, formatting, length, byte, and 3 PM rules."""
    if not isinstance(line, str):
        raise ValueError("Entry must be a str.")
    if "\r" in line or "\n" in line or "\t" in line:
        raise ValueError("Entry must be a single line without CR, LF, or tab characters.")
    if not line.strip():
        raise ValueError("Entry must contain non-whitespace characters.")
    if line != line.strip():
        raise ValueError("Entry must not have leading or trailing whitespace.")
    if "  " in line:
        raise ValueError("Entry must not contain consecutive spaces.")
    if len(line) >= 2 and line[0] == line[-1] and line[0] in ('"', "'"):
        raise ValueError("Entry must not be wrapped in outer quotes.")
    if not (1 <= len(line) <= MAX_ENTRY_CHARS):
        raise ValueError(f"Entry length must be between 1 and {MAX_ENTRY_CHARS} characters.")
    if not all(32 <= ord(ch) <= 126 for ch in line):
        raise ValueError("Entry must contain only printable 7-bit ASCII characters.")
    encoded = line.encode("utf-8")
    if not (1 <= len(encoded) <= MAX_ENTRY_BYTES):
        raise ValueError(f"Entry UTF-8 byte length must be between 1 and {MAX_ENTRY_BYTES} bytes.")
    if THREE_PM_RE.search(line) is None:
        raise ValueError("Entry must explicitly reference 3 PM.")
    return line


def main() -> int:
    """Validate ENTRY and write exact UTF-8 bytes without a trailing newline."""
    validated = validate_entry(ENTRY)
    out_path = resolve_output_path(os.environ.get("OUTPUT_PATH"))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(validated.encode("utf-8"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
