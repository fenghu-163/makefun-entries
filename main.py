from os import environ
from pathlib import Path

line = (
    "Breakaleg, Santa's backup reindeer, has been up all night "
    "polishing the ice outside Rudolph's stall."
)
target = Path(environ.get("OUTPUT_PATH", "/output/entry.txt"))
target.write_bytes(line.encode("utf-8"))
