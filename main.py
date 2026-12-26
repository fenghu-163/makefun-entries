from os import environ
from pathlib import Path

note = (
    'Dear Principal, I made him late. My beep was "too harsh," '
    'so I went with the soft little psssh of his school bus doors closing.'
)
output = Path(environ.get("OUTPUT_PATH", "/output/entry.txt"))
output.write_bytes(note.encode("utf-8"))
