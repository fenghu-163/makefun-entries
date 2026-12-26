from os import environ
from pathlib import Path

note = "Dear Principal, my fault he's late. He slapped my snooze button at seven, so I gave him nine minutes per finger."
output = Path(environ.get("OUTPUT_PATH", "/output/entry.txt"))
output.write_text(note, encoding="utf-8")
