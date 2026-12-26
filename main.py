from os import environ
from pathlib import Path

line = "Santa's backup reindeer is Justin Case. He sleeps in his harness."
target = Path(environ.get("OUTPUT_PATH", "/output/entry.txt"))
target.write_text(line, encoding="utf-8")
