from pathlib import Path

line = (
    "I heard you. I'm up. Long as my big toe's touching carpet, "
    "the next nine minutes count as being up."
)

if __name__ == "__main__":
    Path("/output/entry.txt").write_bytes(line.encode("utf-8"))
