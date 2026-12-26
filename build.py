"""Rebuild the ASCII index of ordered arithmetic tuples, using no puzzles."""
from itertools import product
from math import prod


def build():
    # Each record corresponds to a grid size, cage size and operation.
    # Alternate target and flat string of all its tuples, in digit order.
    for n in range(3, 9):
        for m in range(2, 6):
            groups = {'+': {}, '*': {}}
            if m == 2:
                groups.update({'-': {}, '/': {}})
            for digits in product(range(1, n+1), repeat=m):
                text = ''.join(map(str, digits))
                groups['+'].setdefault(sum(digits), []).append(text)
                groups['*'].setdefault(prod(digits), []).append(text)
                if m == 2:
                    lo, hi = sorted(digits)
                    if hi != lo:
                        groups['-'].setdefault(hi-lo, []).append(text)
                    if hi % lo == 0:
                        groups['/'].setdefault(hi//lo, []).append(text)
            for op, by_target in groups.items():
                yield ' '.join(f'{n}{m}{op}{k} ' + ''.join(by_target[k])
                               for k in sorted(by_target))


if __name__ == '__main__':
    with open('domains.txt', 'w', encoding='ascii', newline='\n') as out:
        for group in build():
            print(group, file=out)
