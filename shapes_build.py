"""Index arithmetic tuples and equality of digits, independent of puzzle geometry."""
from itertools import combinations, product
from math import prod


def build():
    for n in range(3, 9):
        for m in range(2, 6):
            groups = {}
            for row in product(range(1, n+1), repeat=m):
                groups.setdefault(('+', sum(row)), []).append(row)
                groups.setdefault(('*', prod(row)), []).append(row)
                if m == 2:
                    lo, hi = sorted(row)
                    if hi > lo:
                        groups.setdefault(('-', hi-lo), []).append(row)
                    if hi % lo == 0:
                        groups.setdefault(('/', hi//lo), []).append(row)
            for (op, target), rows in sorted(groups.items()):
                yield f'{n}{op} {target} {m}'
                cols = [''.join(map(str, col)) for col in zip(*rows)]
                # Amortize the fixed cost of vector filtering over long lists.
                # Six pairs within positions 0..3. Four more reach position 4.
                if m >= 4 and len(rows) >= 64:
                    pairs = list(combinations(range(4), 2))
                    cols.append(''.join(chr(48 + sum((row[a] == row[b]) << i
                                         for i, (a,b) in enumerate(pairs))) for row in rows))
                    if m == 5:
                        cols.append(''.join(chr(48 + sum((row[i] == row[4]) << i
                                             for i in range(4))) for row in rows))
                yield ' '.join(cols)+'\n'


if __name__ == '__main__':
    with open('domains.txt', 'w', encoding='ascii', newline='\n') as f:
        f.write('\t'.join(build()))
