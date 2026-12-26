"""Exact whole-cage search for a batch of arithmetic Latin squares."""
import os
from itertools import product
from math import prod


def options(n, op, size):
    by_target = {}
    for digits in product(range(1, n + 1), repeat=size):
        if op == b'+':
            t = sum(digits)
        elif op == b'*':
            t = prod(digits)
        elif op == b'-':
            t = abs(digits[0] - digits[1])
        else:
            t, remainder = divmod(max(digits), min(digits))
            if remainder:
                continue
        by_target.setdefault(t, []).append(digits)
    return by_target


def search(cages, used, board):
    if not cages:
        return True
    rest = []
    best = 100000
    for cells, domain in cages:
        remaining = [(mask, digits) for mask, digits in domain if not mask & used]
        if not remaining:
            return False
        if len(remaining) < best:
            best = len(remaining)
            index = len(rest)
        rest.append((cells, remaining))
    cells, choices = rest.pop(index)
    for mask, digits in choices:
        if search(rest, used | mask, board):
            for cell, digit in zip(cells, digits):
                board[cell] = digit + 48
            return True
    return False


def solve(data):
    lines = iter(data.splitlines())
    cache = {}
    results = []
    for _ in range(int(next(lines))):
        n, count = map(int, next(lines).split())
        board = bytearray(n * n)
        used = 0
        cages = []
        for _ in range(count):
            line = next(lines).split()
            op = line[0]
            target, size, *xy = map(int, line[1:])
            cells = [r*n+c for r, c in zip(xy[::2], xy[1::2])]
            weights = [(1 << (8*r)) | (1 << (8*(n+c)))
                       for r, c in zip(xy[::2], xy[1::2])]
            if op == b'=':
                used |= weights[0] << (target - 1)
                board[cells[0]] = target + 48
                continue
            key = n, op, size
            if key not in cache:
                cache[key] = options(n, op, size)
            domain = []
            for digits in cache[key][target]:
                mask = 0
                for weight, digit in zip(weights, digits):
                    mask |= weight << (digit - 1)
                if mask.bit_count() == size * 2 and not mask & used:
                    domain.append((mask, digits))
            cages.append((cells, domain))
        if not search(cages, used, board):
            raise ValueError("no solution")
        results.append(board)
    return b'\n'.join(results) + b'\n'


if __name__ == '__main__':
    source = os.getenv('MAKEFUN_INPUT_DIR', '/input')
    target = os.getenv('MAKEFUN_OUTPUT_DIR', '/output')
    name, = os.listdir(source)
    with open(os.path.join(source, name), 'rb') as stream:
        output = solve(stream.read())
    with open(os.path.join(target, name[:-3] + '.out'), 'wb') as stream:
        stream.write(output)
