"""Cage by cage exact solver."""
import os
from itertools import product
from math import prod
from functools import lru_cache


@lru_cache(None)
def tuples(n, k, op, goal):
    if k == 1:
        return [(goal,)]
    digits = range(1, n + 1)
    values = product(digits, repeat=k)
    if op == b'+':
        return [v for v in values if sum(v) == goal]
    if op == b'*':
        return [v for v in values if prod(v) == goal]
    if op == b'-':
        return [(x, y) for x, y in values if abs(x - y) == goal]
    return [(x, y) for x, y in values if max(x, y) == goal * min(x, y)]


def search(todo, used, grid):
    if not todo:
        return True
    reduced = []
    minimum = float('inf')
    for cells, options in todo:
        live = [(m, ds) for m, ds in options if not m & used]
        if not live:
            return False
        if len(live) < minimum:
            minimum = len(live)
            best = len(reduced)
        reduced.append((cells, live))
    cells, options = reduced.pop(best)
    for mask, digits in options:
        if search(reduced, used | mask, grid):
            for cell, value in zip(cells, digits):
                grid[cell] = value
            return True
    return False


def batch(data):
    lines = iter(data.splitlines())
    result = []
    for _ in range(int(next(lines))):
        n = int(next(lines))
        todo = []
        count = 0
        while count < n*n:
            fields = next(lines).split()
            op = fields.pop(1) if len(fields) > 3 else None
            coords = list(map(int, fields[1:]))
            cells = [r*n+c for r, c in zip(coords[::2], coords[1::2])]
            k = len(cells)
            count += k
            bits = [(1 << (6*r)) | (1 << (36+6*c))
                    for r, c in zip(coords[::2], coords[1::2])]
            options = []
            for digits in tuples(n, k, op, int(fields[0])):
                mask = 0
                for base, d in zip(bits, digits):
                    mask |= base << d
                if mask.bit_count() == k*2:
                    options.append((mask, digits))
            todo.append((cells, options))
        grid = [0]*(n*n)
        if not search(todo, 0, grid):
            raise ValueError("No solution")
        for r in range(0, n*n, n):
            result.append(" ".join(map(str, grid[r:r+n])))
    return ("\n".join(result) + "\n").encode()


if __name__ == '__main__':
    src = os.getenv("MAKEFUN_INPUT_DIR", "/input")
    dst = os.getenv("MAKEFUN_OUTPUT_DIR", "/output")
    name, = os.listdir(src)
    with open(os.path.join(src, name), 'rb') as f:
        answers = batch(f.read())
    with open(os.path.join(dst, name[:-3]+'.out'), 'wb') as f:
        f.write(answers)
