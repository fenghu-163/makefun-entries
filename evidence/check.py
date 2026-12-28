"""Local audit only. Use CPython 3.13. Pass the extracted kit directory."""
import ctypes
import hashlib
import json
import os
import random
import runpy
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
SOURCE = HERE.parent / "main.py"
SEED = 288143


def gate():
    if os.name == "nt":
        buf = (ctypes.c_uint64 * 8)()
        buf[0] = 64
        assert ctypes.windll.kernel32.GlobalMemoryStatusEx(buf)
        free = buf[2] >> 20
    else:
        free = int(Path("/proc/meminfo").read_text().split("MemAvailable:")[1].split()[0]) >> 10
    if free < 800:
        raise RuntimeError(f"Paused at {free} MiB available")
    return free


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read_inputs(data):
    rows = iter(data.splitlines(keepends=True))
    for line in rows:
        h, w, c, k, d, r = map(int, line.split())
        yield h, w, c, k, d, r, b"".join(next(rows) for _ in range(h))


def encode(case):
    return ("%d %d %d %d %d %d\n" % case[:6]).encode() + case[6]


def reference(case):
    """Coordinates, sets of claiming letters, and explicit simultaneous updates."""
    h, w, c, k, d, wrap, raw = case
    board = [list(line) for line in raw.decode().splitlines()]
    assert len(board) == h and all(len(s) == w for s in board)
    wave = [(y, x, letter) for y, row in enumerate(board)
            for x, letter in enumerate(row) if letter.isalpha()]
    moves = [(dy, dx) for dy in (-1, 0, 1) for dx in (-1, 0, 1)
             if (dx or dy) and (d == 8 or not (dx and dy))]
    for _ in range(k):
        claims = {}
        for y, x, letter in wave:
            for dy, dx in moves:
                row, col = y + dy, x + dx
                if wrap:
                    row %= h
                    col %= w
                elif row < 0 or col < 0 or row >= h or col >= w:
                    continue
                if board[row][col] == ".":
                    claims.setdefault((row, col), set()).add(letter)
        wave = []
        for (y, x), owners in claims.items():
            if len(owners) > 1:
                board[y][x] = "!"
            else:
                label, = owners
                board[y][x] = label
                wave.append((y, x, label))
        if not wave:
            break
    final = "".join("".join(line) for line in board)
    return [final.count(ch) for ch in "ABCDEFGH"[:c] + "!"]


def board(h, w, c, k, d, r, rows):
    return h, w, c, k, d, r, b"\n".join(rows) + b"\n"


def random_grid(rng, h, w, c, k, d, r, density, sources):
    n = h * w
    cells = bytearray(rng.randbytes(n).translate(bytes(35 if i < density else 46 for i in range(256))))
    for p in rng.sample(range(n), min(n, sources)):
        cells[p] = rng.randrange(65, 65+c)
    return board(h, w, c, k, d, r, [cells[i:i+w] for i in range(0, n, w)])


def snake(h, w, step, d, wrap, extra=()):
    rows = [bytearray(b"." * w if y % 2 == 0 else b"#" * w) for y in range(h)]
    for y in range(1, h, 2):
        rows[y][-1 if y%4 == 1 else 0] = 46
    rows[0][0] = 65
    for i, j, letter in extra:
        rows[i][j] = letter
    return board(h, w, 8, step, d, wrap, rows)


def samples():
    rng = random.Random(SEED)
    for i in range(1024):
        h, w = rng.randrange(20, 48), rng.randrange(20, 62)
        yield "random", random_grid(
            rng, h, w, 2+i%7, rng.choice((10, 11, 25, 95, 96, 101, 10000)),
            4 if i&1 else 8, (i//2)%2, rng.choice((0, 50, 111, 113, 140, 200, 250)),
            rng.choice((0, 1, 2, 5, 15, 50, 200, h*w)))
    for d in (4, 8):
        for wrap in (0, 1):
            for k in (10, 95, 96, 255, 256, 257, 999, 1000, 1001, 9999, 10000):
                yield "corridors", snake(101, 201, k, d, wrap)
                yield "corridors", snake(121, 151, k, d, wrap, [(20, 8, 68), (88, 136, 72)])
            for h, w in [(20, 1000), (300, 20), (90, 1000), (300, 300),
                         (128, 129), (127, 129), (159, 160), (161, 162),
                         (255, 257), (279, 322), (95, 773), (241, 96)]:
                rows = [bytearray(b"."*w) for _ in range(h)]
                for y in (0, 1, h//2-1, h//2, h//2+1, h-1):
                    for x in (0, w-1, w//2-1, w//2+1, 63, 65):
                        if x < w:
                            rows[y][x] = rng.randrange(65, 73)
                yield "seams", board(h, w, 8, 101, d, wrap, rows)
                yield "seams", random_grid(rng, h, w, 2, 20, d, wrap, 78, 900)
                yield "seams", random_grid(rng, h, w, 3, 21, d, wrap, 130, 20)
    # All combinations of walls, A, B and empty around a single open point.
    for d in (4, 8):
        for wrap in (0, 1):
            for pattern in range(256):
                cells = [bytearray(b"#"*20) for _ in range(20)]
                cells[0][0] = cells[1][1] = 46
                for i, (y,x) in enumerate(((0,-1),(0,1),(1,0),(-1,0))):
                    cells[y][x] = b"#.AB"[(pattern >> (2*i)) & 3]
                yield "corners", board(20, 20, 2, 10, d, wrap, cells)


def held():
    rng = random.Random(620801)
    for i, (h, w) in enumerate([(300, 300), (222, 392), (232, 180), (101, 877),
                               (90, 1000), (248, 345), (135, 645), (61, 954),
                               (239, 289), (278, 320), (83, 233), (72, 83)]):
        yield random_grid(rng, h, w, 2+i%7, [33, 210, 874, 140, 23, 380][i%6],
                          4 if i%2 else 8, (i//2)%2, [20, 85, 110, 130, 46][i%5],
                          [1000, 23, 4, 8, 80, 42, 15][i%7])
    yield snake(99, 189, 9000, 4, 0, [(42, 40, 67)])
    yield snake(123, 139, 2453, 8, 1, [(34, 56, 66), (108, 90, 71)])


def test():
    kit = Path(sys.argv[1])
    manifest = json.loads((kit / "kit.json").read_text())
    for item in manifest["files"]:
        assert digest((kit / item["path"]).read_bytes()) == item["sha256"]
    program = runpy.run_path(str(SOURCE))
    audit = {"kit": manifest["bundle_sha256"], "kit_files": len(manifest["files"]),
             "main": digest(SOURCE.read_bytes()), "seed": SEED, "runtime": sys.version,
             "groups": {}, "official": {}}
    rolling = hashlib.sha256()
    check_count = 0
    minimum = gate()

    def compare(group, case):
        nonlocal check_count, minimum
        if check_count % 32 == 0 or case[0]*case[1] >= 5000:
            minimum = min(minimum, gate())
        answer = reference(case)
        for key in ("solve", "walk"):
            got = program[key](*case)
            assert got == answer, (group, check_count, case[:6], key, answer, got)
        check_count += 1
        rolling.update(encode(case))
        rolling.update(str(answer).encode())
        audit["groups"][group] = audit["groups"].get(group, 0) + 1
        return answer

    for f in sorted((kit/"examples"/"input").glob("*.in")):
        raw = f.read_bytes()
        expected = (kit/"examples"/"reference"/(f.stem+".out")).read_bytes()
        cases = list(read_inputs(raw))
        answers = [x for case in cases for x in compare("official", case)]
        assert list(map(int, expected.splitlines())) == answers
        for _ in range(2):
            assert program["run"](raw).encode() == expected
        audit["official"][f.stem] = [len(cases), len(answers), digest(expected)]
    for group, case in samples():
        compare(group, case)
    for case in held():
        compare("held", case)
    audit.update(cases=check_count, min_free_mib=minimum, cases_and_answers_sha256=rolling.hexdigest())
    print(json.dumps(audit, indent=2))
    (HERE / "exact.json").write_text(json.dumps(audit, indent=2)+"\n", newline="\n")


if __name__ == "__main__":
    test()
