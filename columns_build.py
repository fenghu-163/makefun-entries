"""Arithmetic domains grouped by cell position, generated without puzzles."""
from itertools import product
from math import prod


def build():
    for n in range(3, 9):
        for m in range(2, 6):
            groups = {}
            for digits in product(range(1, n+1), repeat=m):
                groups.setdefault(('+', sum(digits)), []).append(digits)
                groups.setdefault(('*', prod(digits)), []).append(digits)
                if m == 2:
                    lo, hi = sorted(digits)
                    if hi != lo:
                        groups.setdefault(('-', hi-lo), []).append(digits)
                    if hi % lo == 0:
                        groups.setdefault(('/', hi//lo), []).append(digits)
            for (op, target), rows in sorted(groups.items()):
                yield f'{n}{op} {target} {m}'
                yield ' '.join(''.join(map(str, col)) for col in zip(*rows)) + '\n'


if __name__ == '__main__':
    with open('domains.txt', 'w', encoding='ascii', newline='\n') as f:
        f.write('\t'.join(build()))
