"""Build shape-independent arithmetic tuples. No puzzles or solutions as input."""
from itertools import product
from math import prod

def build():
    with open('tuples.txt', 'wb') as f:
        for n in (4, 5, 6):
            for k in range(2, 7):
                by_rule = {}
                def add(op, t, digits):
                    key = f'{t} {op}'.encode()
                    by_rule.setdefault(key, []).append(digits)
                for values in product(range(1, n+1), repeat=k):
                    a, b, *_ = values
                    # The runtime orders three cells as a length-two path.
                    if a == b or k >= 3 and b == values[2]:
                        continue
                    digits = bytes(x + 48 for x in values)
                    add('+', sum(values), digits)
                    add('*', prod(values), digits)
                    if k == 2:
                        add('-', abs(a-b), digits)
                        if max(a,b) % min(a,b) == 0:
                            add('/', max(a,b)//min(a,b), digits)
                # Each (board size, cage size) block holds a key line followed
                # by one line of candidate strings per key, in the same order.
                f.write(b'|'.join(by_rule) + b'\n')
                for records in by_rule.values():
                    f.write(b' '.join(records) + b'\n')
                if n < 6 or k < 6:
                    f.write(b'\n')

if __name__ == '__main__':
    build()
