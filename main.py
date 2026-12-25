import os
from pathlib import Path

ENTRY = "You wedged me behind the air fryer until my dial hit 7, so I burned your toast black; let your golden child scrape it."


def main() -> None:
    output_path = Path(os.environ.get("OUTPUT_PATH", "/output/entry.txt"))
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(ENTRY, encoding="utf-8")
    print(ENTRY)


if __name__ == "__main__":
    main()
