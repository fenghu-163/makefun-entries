"""Reproducible tests and profiling for Life Sprint, using the standard library."""
import hashlib
import os
import random
import sys
import time
from pathlib import Path
from statistics import median

ROOT = Path(__file__).resolve().parent


def render(h, w, steps, wrap, coords):
    body = bytearray((b"." * w + b"\n") * h)
    for y, x in coords:
        body[(y % h) * (w + 1) + x % w] = 35
    return f"{h} {w} {steps} {wrap}\n".encode() + body


def oracle(h, w, steps, wrap, cells):
    for _ in range(steps):
        counts = {}
        for y, x in cells:
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    if dx == dy == 0:
                        continue
                    r, c = y + dy, x + dx
                    if wrap:
                        r, c = r % h, c % w
                    if 0 <= r < h and 0 <= c < w:
                        counts[r, c] = counts.get((r, c), 0) + 1
        cells = {k for k, v in counts.items() if v == 3 or v == 2 and k in cells}
    checksum = sum((y + 1) * 1000003 + x + 1 for y, x in cells)
    return f"{len(cells)} {checksum % (1 << 64)}\n".encode()


def small(solve):
    rng = random.Random(72163)
    total = 0
    for wrap in range(2):
        for mask in range(512):
            cells = {divmod(i, 3) for i in range(9) if mask & (1 << i)}
            for g in (1, 4):
                data = render(3, 3, g, wrap, cells)
                assert solve(data) == oracle(3, 3, g, wrap, cells), (mask, g, wrap)
                total += 1
    for t in range(500):
        h = rng.choice((3, 4, 5, 7, 13, 20))
        w = rng.choice((3, 5, 9, 16, 31, 48, 65))
        g, wrap = rng.randrange(16), rng.randrange(2)
        density = rng.choice((0, .1, .33, .45, .87, 1))
        cells = {divmod(i, w) for i in range(h * w) if rng.random() < density}
        data = render(h, w, g, wrap, cells)
        ans = oracle(h, w, g, wrap, cells)
        assert solve(data) == ans, (t, data, ans, solve(data))
        total += 1
    print('small boards', total, 'passed')


GLIDER = ('.#.', '..#', '###')
BLOCK = ('##', '##')
BLINK = ('###',)
PENTA = ('.##', '##.', '.#.')
ACORN = ('.#.....', '...#...', '##..###')
GUN = (
    '........................#',
    '......................#.#',
    '............##......##............##',
    '...........#...#....##............##',
    '##........#.....#...##',
    '##........#...#.##....#.#',
    '..........#.....#.......#',
    '...........#...#',
    '............##',
)


def place(pat, y, x, rot=0):
    for j, line in enumerate(pat):
        for i, c in enumerate(line):
            if c == '#':
                a, b = j, i
                for _ in range(rot):
                    a, b = -b, a
                yield y + a, x + b


def boundaries(solve):
    rng = random.Random(72165)
    total = 0
    for t in range(60):
        h, w = ((500, 500), (65, 4000), (4000, 64), (601, 777))[t % 4]
        wrap = (t // 4) % 2
        steps = (0, 1, 2, 31, 32, 33, 63, 64, 65, 115)[t % 10]
        points = set()
        for y, x in ((0, 0), (h - 2, w - 2), (15, 15), (15, 78 + t % 3),
                     (45, w - 2), (h - 3, 32), (h // 2, w // 2)):
            points.update(place(rng.choice((BLOCK, GLIDER, PENTA, BLINK)),
                                y, x, rng.randrange(4)))
        cells = {(r % h, c % w) for r, c in points}
        data = render(h, w, steps, wrap, cells)
        ans = oracle(h, w, steps, wrap, cells)
        assert solve(data) == ans, (t, ans, solve(data))
        total += 1
    for w in (3, 8, 63, 64, 67, 131):
        for g in (32, 111, 1801):
            full = {c for c in range(w) if rng.random() < 0.38}
            cells = {(r, c) for r in range(3) for c in full}
            data = render(3, w, g, 1, cells)
            assert solve(data) == oracle(3, w, g, 1, cells), (g, w)
            total += 1
    print('boundary boards', total, 'passed')


def pack():
    rng = random.Random(72164)
    for h, w, g, wrap, density in (
        (381, 509, 1010, 0, 0.4),
        (299, 363, 1347, 1, 0.35),
        (897, 901, 17, 0, 0.42),
        (51, 67, 18005, 1, 0.38),
        (173, 211, 4043, 0, 0.31),
        (3, 4897, 6405, 1, 0.37),
    ):
        board = (divmod(i, w) for i in range(h * w) if rng.random() < density)
        yield 'soup' + str(h), render(h, w, g, wrap, board)
    mix = set(place(PENTA, 1000, 1300))
    for i in range(42):
        mix.update(place((GLIDER, BLOCK, BLINK)[i % 3], rng.randrange(50, 2750),
                         rng.randrange(50, 2350), i % 4))
    yield 'mixed', render(2800, 2400, 209, 0, mix)
    ships = set()
    for i in range(30):
        ships.update(place(GLIDER, 1998 if i % 2 else 100 + i * 55,
                           35 + i * 70 if i % 2 else 2398))
    yield 'ships', render(2000, 2400, 435, 1, ships)
    yield 'gun', render(1000, 1000, 537, 0, place(GUN, 360, 310))
    yield 'acorn', render(1600, 1500, 700, 0, place(ACORN, 810, 713))


def get_solver(path):
    import runpy
    return runpy.run_path(str(path))['solve']


def checked_reference(data):
    """Compute a separate exact answer for every case in the benchmark.

    Sparse boards use the cell oracle even when they are millions of cells.
    For soups use one hexadecimal digit per cell. An inclusive sum of nine
    cells is at most nine, so ordinary integer addition cannot carry between
    the digits. This avoids the candidate's bit-plane adder and band rule.
    """
    header, grid = data.split(b"\n", 1)
    h, w, steps, wrap = map(int, header.split())
    if grid.count(b'#') < 1000 and min(h, w) >= 64:
        live = set()
        pos = grid.find(b'#')
        while pos >= 0:
            live.add(divmod(pos, w + 1))
            pos = grid.find(b'#', pos + 1)
        return oracle(h, w, steps, wrap, live)

    # Padding digits separate the rows, including on a torus. Replicate
    # only the missing side of a row and then the missing top/bottom row.
    digits = grid.translate(bytes.maketrans(b"#.\n", b"100"))
    board = int(digits[::-1], 16)
    pitch = 4 * (w + 1)
    row_units = int("1" * w, 16)
    first = int(("0" * w + "1") * h, 16)
    units = first * row_units
    relevant = 15 * units
    last = (w - 1) * 4
    end = pitch * (h - 1)
    for _ in range(steps):
        across = board + (board << 4) + (board >> 4)
        if wrap:
            across += ((board & first) << last) + ((board >> last) & first)
        across &= relevant
        total = across + (across << pitch) + (across >> pitch)
        if wrap:
            total += (across >> end) + ((across & (15 * row_units)) << end)
        # Mask each comparison to bit zero of its own digit. The low
        # three bits suffice for equality to 3 and 4 in the range 0..9.
        low = total & units
        mid = (total >> 1) & units
        high = (total >> 2) & units
        full = low & mid & (units ^ high)
        kept = board & high & (units ^ (low | mid))
        board = full | kept

    count = checksum = 0
    for y in range(h):
        row = board & row_units
        for x in range(w):
            if row & 1:
                count += 1
                checksum += (y + 1) * 1000003 + (x + 1)
            row >>= 4
        board >>= pitch
    return f"{count} {checksum % (1 << 64)}\n".encode()


def measure(paths, reps):
    print('Python', sys.version, 'samples', reps, flush=True)
    solvers = []
    for path in paths:
        print(path, hashlib.sha256(Path(path).read_bytes()).hexdigest(), flush=True)
        solve = get_solver(path)
        small(solve)
        boundaries(solve)
        solvers.append(solve)
    sums = [0.0] * len(paths)
    fingerprint = hashlib.sha256()
    for name, data in pack():
        fingerprint.update(data)
        times = [[] for _ in solvers]
        answer = checked_reference(data)
        for turn in range(reps):
            order = list(enumerate(solvers))
            if turn % 2:
                order.reverse()
            for i, solve in order:
                t = time.perf_counter_ns()
                out = solve(data)
                times[i].append((time.perf_counter_ns() - t) / 1e6)
                assert out == answer, (name, paths[i], out, answer)
        meds = list(map(median, times))
        print(name, data.split(b'\n', 1)[0].decode(), answer.strip().decode(),
              'ms', *(round(v, 3) for v in meds), flush=True)
        for i, v in enumerate(meds):
            sums[i] += v
    print('sum of medians ms', *(round(v, 3) for v in sums))
    print('input sha256', fingerprint.hexdigest())


if __name__ == '__main__':
    measure(sys.argv[1:] or [ROOT / 'main.py'], int(os.environ.get('LIFE_REPS', '3')))
