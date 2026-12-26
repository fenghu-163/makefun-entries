from os import environ
from pathlib import Path


excuse = (
    "Sorry, you gave us ten minutes back. I saw Greg's hand go up, "
    "so I grabbed a nap before he could spend mine."
)
output = Path(environ.get("OUTPUT_PATH", "/output/entry.txt"))
output.write_text(excuse, encoding="utf-8")
