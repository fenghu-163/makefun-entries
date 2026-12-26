"""Independent cross-check and deterministic stress data. Run beside entry/ and kit/."""
from collections import Counter
from hashlib import sha256
from itertools import product
from math import prod
from pathlib import Path
from random import Random
import runpy
import sys

seed = 20261226
rng = Random(seed)
solve = runpy.run_path('entry/main.py')['solve']


def arithmetic(op, digits):
    if op == '=':
        return digits[0]
    if op == '+':
        return sum(digits)
    if op == '*':
        return prod(digits)
    if op == '-':
        return max(digits) - min(digits)
    assert op == '/'
    value, remainder = divmod(max(digits), min(digits))
    return 0 if remainder else value


def check(n, cages, line):
    grid = tuple(int(c) for c in line)
    assert len(grid) == n*n and line.isdigit()
    wanted = set(range(1, n+1))
    for i in range(n):
        assert set(grid[i*n:i*n+n]) == set(grid[i::n]) == wanted
    assert sorted(cell for _, _, cells in cages for cell in cells) == list(range(n*n))
    for op, target, cells in cages:
        assert arithmetic(op, [grid[i] for i in cells]) == target > 0


def unpack(data):
    lines = iter(data.decode().splitlines())
    for _ in range(int(next(lines))):
        n, count = map(int, next(lines).split())
        cages = []
        for _ in range(count):
            op, t, length, *numbers = next(lines).split()
            cells = [int(r)*n+int(c) for r,c in zip(numbers[::2],numbers[1::2])]
            assert len(cells) == int(length)
            cages.append((op, int(t), cells))
        yield n, cages
    assert next(lines, None) is None


def pack(puzzles):
    rows = [str(len(puzzles))]
    for n, cages in puzzles:
        rows.append(f'{n} {len(cages)}')
        for op, t, cells in cages:
            parts = ' '.join(f'{i//n} {i%n}' for i in cells)
            rows.append(f'{op} {t} {len(cells)} {parts}')
    return ('\n'.join(rows)+'\n').encode()


def shuffle(cages):
    for _, _, cells in cages:
        rng.shuffle(cells)
    rng.shuffle(cages)


def latin(n):
    # Find n random disjoint perfect matchings between columns and symbols.
    available = [list(range(1,n+1)) for _ in range(n)]
    square = []
    for _ in range(n):
        mate = {}

        def augment(c, seen):
            rng.shuffle(available[c])
            for x in available[c]:
                if x not in seen:
                    seen.add(x)
                    if x not in mate or augment(mate[x], seen):
                        mate[x] = c
                        return True
            return False
        for c in range(n):
            assert augment(c, set())
        row = [0] * n
        for digit, c in mate.items():
            row[c] = digit
            available[c].remove(digit)
        square.extend(row)
    return square


def sample(n, profile):
    matrix = latin(n)
    cells = set(range(n*n))
    cages = []
    # Include awkward disconnected and diagonal cages in the stress mix.
    while cells:
        i = rng.choice(sorted(cells))
        group = [i]
        cells.remove(i)
        length = rng.choice({
            'pairs': [1,2,2,2,2,2,2,2,2,2,2],
            'mixed': [1,1,1,2,2,2,2,2,3,3,3,4,4,5],
            'large': [1,1,2,3,4,4,5,5],
            'loose': [2,2,2,3,3,4,5],
        }[profile])
        while len(group) < length and cells:
            touching = [j for j in sorted(cells) if any(
                abs(i//n-j//n) + abs(i%n-j%n) == 1 for i in group)]
            if length == 2 and rng.random() < 0.24:
                touching = [j for j in sorted(cells) if j//n == i//n or j%n == i%n]
            if profile == 'loose' and rng.random() < 0.4:
                touching = sorted(cells)
            if not touching:
                break
            j = rng.choice(touching)
            group.append(j)
            cells.remove(j)
        digits = [matrix[j] for j in group]
        if len(group) == 1:
            op = '='
        else:
            options = ['+', '*']
            if len(group) == 2:
                if arithmetic('-', digits):
                    options.extend(['-'] * (3 if profile == 'pairs' else 1))
                if arithmetic('/', digits):
                    options.extend(['/'] * 3)
            op = rng.choice(options)
        cages.append((op, arithmetic(op, digits), group))
    shuffle(cages)
    return cages, ''.join(map(str, matrix))


def oracle(n, cages, line, budget=1500):
    # Algorithm X with one column per cage and two Latin constraints per
    # cell. Entries of cols are bitsets of *candidate IDs*, not digit masks.
    # The planted square is checked separately. Count up to 2 completions.
    check(n, cages, line)
    fixed = {(i//n, int(line[i])) for op,t,(i,*_) in cages if op == '='}
    fixed_c = {(i%n, int(line[i])) for op,t,(i,*_) in cages if op == '='}
    cols = [0] * (len(cages)+2*n*n)
    choices = []
    for j, (op, t, cells) in enumerate(cages):
        if op == '=':
            values = [(t,)]
        else:
            allowed = [[x for x in range(1, n+1) if
                        (i//n,x) not in fixed and (i%n,x) not in fixed_c] for i in cells]
            values = product(*allowed)
        for digits in values:
            if arithmetic(op, digits) != t:
                continue
            row = {j}
            for i, d in zip(cells, digits):
                row.add(len(cages)+i//n*n+d-1)
                row.add(len(cages)+n*n+i%n*n+d-1)
            if len(row) != 1+len(cells)*2:
                continue
            for k in row:
                cols[k] |= 1 << len(choices)
            choices.append(tuple(row))
    nodes = 0

    def count(rem, active):
        nonlocal nodes
        nodes += 1
        if nodes > budget:
            raise OverflowError
        if not rem:
            return 1
        column = min(rem, key=lambda k: (cols[k] & active).bit_count())
        mask = cols[column] & active
        total = 0
        while mask:
            bit = mask & -mask
            mask ^= bit
            row = choices[bit.bit_length()-1]
            allowed = active
            for k in row:
                allowed &= ~cols[k]
            total += count(rem.difference(row), allowed)
            if total >= 2:
                return 2
        return total

    try:
        multiplicity = count(set(range(len(cols))), (1 << len(choices))-1)
    except OverflowError:
        return -1, nodes
    assert multiplicity >= 1
    return multiplicity, nodes


def public():
    total = 0
    for path in sorted(Path('kit/examples/input').glob('*.in')):
        ref = (path.parent.parent / 'reference' / (path.stem+'.out')).read_bytes()
        data = path.read_bytes()
        puzzles = list(unpack(data))
        assert data == pack(puzzles)
        assert solve(data) == ref
        for (n, cages), answer in zip(puzzles, ref.decode().split(), strict=True):
            check(n, cages, answer)
            assert oracle(n, cages, answer, 20000)[0] == 1
        for _ in range(12):
            for _, cages in puzzles:
                shuffle(cages)
            assert solve(pack(puzzles)) == ref
            total += len(puzzles)
        print(path.stem, len(puzzles), 'proved unique', flush=True)
    print('Shuffled public cases:', total, flush=True)


def validate_table():
    it = iter(Path('entry/domains.txt').read_text().split())
    remaining = dict(zip(it,it))
    groups = tuples = 0
    for n in range(3,9):
        for m in range(2,6):
            for op in ('+-*/' if m == 2 else '+*'):
                expected = Counter()
                for digits in product(range(1,n+1), repeat=m):
                    t = arithmetic(op, digits)
                    if t:
                        expected[t] += 1
                for t, count in expected.items():
                    raw = remaining.pop(f'{n}{m}{op}{t}')
                    assert len(raw) == m*count
                    pieces = set(raw[i:i+m] for i in range(0,len(raw),m))
                    assert len(pieces) == count
                    for p in pieces:
                        ds = list(map(int, p))
                        assert 1 <= min(ds) <= max(ds) <= n
                        assert arithmetic(op, ds) == t
                    tuples += count
                    groups += 1
    assert not remaining
    print('Table:', groups, 'groups and', tuples, 'tuples', flush=True)


def generate(per_family):
    for name in ('input', 'reference'):
        (Path('extra') / name).mkdir(parents=True, exist_ok=True)
    print('Seed', seed)
    for profile in ('pairs', 'mixed', 'large', 'loose'):
        puzzles, answers = [], []
        counts = Counter()
        while len(answers) < per_family:
            n = 8 if profile == 'pairs' else rng.choice(
                [5,6,7,7,8,8,8] if profile == 'mixed' else [3,4,5,6,6,7,8])
            cages, line = sample(n, profile)
            mult, nodes = oracle(n, cages, line)
            counts['aborted' if mult < 0 else 'multiple' if mult == 2 else 'unique'] += 1
            if mult != 1:
                continue
            counts['max_nodes'] = max(counts['max_nodes'], nodes)
            counts['no_givens'] += int(all(op != '=' for op,t,cells in cages))
            for op,t,cells in cages:
                counts['repeat'] += len({line[i] for i in cells}) < len(cells)
                counts['size5'] += len(cells)==5
                counts['ratio_one'] += op=='/' and t==1
            puzzles.append((n, cages))
            answers.append(line)
        for j in range(0,len(answers),64):
            f = f'{profile}-{j//64}'
            data = pack(puzzles[j:j+64])
            expected = ('\n'.join(answers[j:j+64])+'\n').encode()
            assert solve(data) == expected
            Path('extra/input', f+'.in').write_bytes(data)
            Path('extra/reference', f+'.out').write_bytes(expected)
            print(f, sha256(data).hexdigest(), flush=True)
        print(profile, dict(counts), flush=True)


if __name__ == '__main__':
    validate_table()
    public()
    generate(int(sys.argv[1]) if len(sys.argv)>1 else 64)
