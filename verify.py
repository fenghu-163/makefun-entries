"""Optional local tests. Run python -B verify.py [path/to/examples/input]."""
from hashlib import sha256
from pathlib import Path
from random import Random
from statistics import median
import sys
import time

import build_maps
import main


def toggle(h, w, indices):
    # Independent cell-by-cell replay, without the solver's bit recurrence.
    grid = bytearray(b'0' * (h * w))
    for i in indices:
        grid[i] ^= 1
        if i >= w:
            grid[i - w] ^= 1
        if i + w < len(grid):
            grid[i + w] ^= 1
        if i % w:
            grid[i - 1] ^= 1
        if i % w != w - 1:
            grid[i + 1] ^= 1
    return b''.join(grid[i:i + w] + b'\n' for i in range(0, len(grid), w))


def verify(data):
    result = main.solve(data)
    assert main.solve(data) == result
    lines = iter(data.splitlines())
    out = iter(result.splitlines())
    count = 0
    for header in lines:
        h, w = map(int, header.split())
        board = b''.join(next(lines) + b'\n' for _ in range(h))
        rows = [next(out) for _ in range(h)]
        assert all(len(row) == w and not row.strip(b'01') for row in rows)
        presses = (i for i, ch in enumerate(b''.join(rows)) if ch == 49)
        assert toggle(h, w, presses) == board, (h, w, count)
        count += 1
    assert next(out, None) is None
    return count


def singular(h, w):
    basis = []
    for j in range(w):
        p, q = 0, 1 << j
        for _ in range(h):
            p, q = q, p ^ q ^ (q >> 1) ^ ((q << 1) & ((1 << w) - 1))
        for v in sorted(basis, reverse=True):
            q = min(q, q ^ v)
        if not q:
            return True
        basis.append(q)
    return False


def tests():
    rng = Random(172926)
    dims = [(h, w) for h in range(3, 41) for w in range(3, 41)]

    def board(h, w, rate=0.5, presses=None):
        if presses is None:
            presses = (i for i in range(h * w) if rng.random() < rate)
        return f'{h} {w}\n'.encode() + toggle(h, w, presses)

    def pick(shapes, count):
        return rng.choices(shapes, k=count)

    groups = [
        pick([s for s in dims if min(s) >= 30], 17),
        pick([s for s in dims if s[0] == s[1]], 35),
        pick([s for s in dims if s[0] != s[1]], 55),
        pick([s for s in dims if min(s) <= 8 and max(s) >= 20], 200),
        pick([s for s in dims if singular(*s)], 55),
        pick(dims, 45),
        pick([s for s in dims if min(s) >= 10], 40),
        pick([s for s in dims if max(s) <= 12], 640),
        pick(dims, 47),
        pick(dims, 50),
    ]
    cases = []
    for j, group in enumerate(groups):
        group += [(40, 40), (36, 32), (27, 35)]
        cases.append(b''.join(board(h, w, (0.016 if i % 9 else 0) if j == 5 else 0.5)
                              for i, (h, w) in enumerate(group)))
    digest = sha256(b''.join(cases)).hexdigest()
    assert digest == '50d48169ca8e74f063fa2c8c7fb05c28db3b392935c1a4e2bc3e826e22dd2c7d'
    assert build_maps.build() == main.maps
    count = sum(map(verify, cases))
    assert count == 1214
    count += verify(b''.join(board(*s) for s in dims))
    count += verify(b''.join(board(h, w, presses=[h * w - 1]) for h, w in dims))
    count += verify(b''.join(board(*s, presses=[]) for s in dims))
    for h, w in [(2, 2), (3, 3), (3, 4), (4, 3)]:
        count += verify(b''.join(board(h, w, presses=[i for i in range(h*w) if x >> i & 1])
                                 for x in range(1 << (h*w))))
    assert count == 14266
    if len(sys.argv) > 1:
        examples = sorted(Path(sys.argv[1]).glob('*.in'))
        assert len(examples) == 4
        count += sum(verify(p.read_bytes()) for p in examples)
        assert count == 14316
    print(count, 'boards passed twice. Generated input SHA-256', digest)
    samples = []
    for _ in range(11):
        start = time.perf_counter_ns()
        for data in cases:
            main.solve(data)
        samples.append((time.perf_counter_ns() - start) / 1e6)
    print('Ten files, in-process median in ms', median(samples))


if __name__ == '__main__':
    tests()
