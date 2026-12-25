import os
from pathlib import Path

ENTRY = (
    "Yesterday you slammed my snooze bar so hard my screen flashed 88:88, "
    "so at 6:00 AM I dimmed my red digits and prayed you wouldn't notice me."
)


def main() -> None:
    output_path = Path(os.environ.get("OUTPUT_PATH", "/output/entry.txt"))
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(ENTRY, encoding="utf-8")
    print(ENTRY)


if __name__ == "__main__":
    main()
