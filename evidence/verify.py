"""Independent tuple check and exact-cover oracle. Work in this directory with entry/ and kit/."""
from collections import Counter
from itertools import product, permutations
from math import prod
from pathlib import Path
from random import Random
from runpy import run_path
from time import perf_counter
from functools import lru_cache
import sys

rng = Random(20261226)
runner = run_path('entry/main.py')
solve = runner['batch']
digits = {n:set(range(1,n+1)) for n in (4,5,6)}
perms = {n:list(permutations(digits[n])) for n in digits}
stats = Counter()

def operators(values):
    if len(values) == 1:
        return {'':values[0]}
    result = {'+':sum(values), '*':prod(values)}
    if len(values) == 2:
        x,y = sorted(values)
        if y != x:
            result['-'] = y-x
            if y % x == 0:
                result['/'] = y//x
    return result

@lru_cache(None)
def all_options(n,k):
    groups = {}
    for v in product(range(1,n+1), repeat=k):
        for op,target in operators(v).items():
            groups.setdefault((op,target), []).append(v)
    return groups


def check_tables():
    found = set()
    total = 0
    for n in digits:
        for k in range(2,7):
            for (op,g), records in all_options(n,k).items():
                good = [bytes(48+i for i in v) for v in records
                        if v[0] != v[1] and (k == 2 or v[1] != v[2])]
                if not good:
                    continue
                key = f'{g} {op}'.encode()
                actual = runner['tables'][n][k][key].split()
                assert len(actual) == len(good) and set(actual) == set(good)
                found.add((n,k,key))
                total += len(good)
    assert len(found) == sum(len(m) for ns in runner['tables'].values() for m in ns[2:])
    print('checked',len(found),'arithmetic groups,',total,'records',flush=True)


def latin(n):
    # Random row permutations, rejecting repetitions in every column.
    board = []
    for r in range(n):
        choices = perms[n].copy()
        rng.shuffle(choices)
        row = next(v for v in choices if all(v[i] not in board[i::n] for i in range(n)))
        board.extend(row)
    return board


def make(n,mode):
    grid = latin(n)
    cells = set(range(n*n))
    groups = []
    while cells:
        start = rng.choice(sorted(cells))
        part = [start]
        cells.remove(start)
        sizes = [(1,2,2,2,3,3,4), (2,2,3,4,4,5,6), (2,), (1,2,3,3,4), (2,3,3,4,5,6)]
        k = rng.choice(sizes[mode])
        while len(part) < k:
            adj = {y for x in part for y in cells
                   if abs(x//n-y//n)+abs(x%n-y%n) == 1}
            if not adj:
                break
            y = rng.choice(sorted(adj))
            cells.remove(y)
            part.append(y)
        rng.shuffle(part)
        values = [grid[i] for i in part]
        options = operators(values)
        if mode == 2 and len(part) == 2:
            op = rng.choice([op for op in options if op in '-/'])
        elif mode == 3 and len(part) > 1:
            op = '*'
        else:
            op = rng.choice(list(options))
        groups.append((part,op,options[op]))
    rng.shuffle(groups)
    return n,groups,grid


def dump(n,groups):
    seq = [str(n)]
    for cells,op,t in groups:
        seq.append(' '.join([str(t)]+([op] if op else [])+[f'{x//n} {x%n}' for x in cells]))
    return ('\n'.join(seq)+'\n').encode()


def valid(n,groups,grid):
    assert len(grid)==n*n
    for r in range(n):
        assert set(grid[r*n:r*n+n]) == set(grid[r::n]) == digits[n]
    for cells,op,target in groups:
        assert operators([grid[i] for i in cells]).get(op) == target


def oracle(n,groups):
    # Set-based Algorithm X. One column per cage and per digit in each line.
    rows = []
    covers = {}
    for i,(cells,op,t) in enumerate(groups):
        for vals in all_options(n,len(cells))[op,t]:
            cols = {i}
            for cell,d in zip(cells,vals):
                cols.update([('R',cell//n,d), ('C',cell%n,d)])
            if len(cols) == len(cells)*2+1:
                for c in cols:
                    covers.setdefault(c,set()).add(len(rows))
                rows.append((cols,dict(zip(cells,vals))))
    assert len(covers) == len(groups)+2*n*n
    answers = []
    def search(need, assigned):
        if not need:
            answers.append([assigned[i] for i in range(n*n)])
            return
        opts = min(need.values(),key=len)
        for row in opts:
            cover,values = rows[row]
            conflicts = set().union(*(need[c] for c in cover))
            search({c:rs-conflicts for c,rs in need.items() if c not in cover},assigned|values)
            if len(answers) >= 2:
                break
    search(covers,{})
    return answers


def random_tests(count):
    unique = []
    for t in range(count):
        n, groups, grid = make(4+(t%3), t%5)
        data = dump(n,groups)
        got = list(map(int,solve(b'1\n'+data).split()))
        valid(n,groups,got)
        for cells,op,g in groups:
            stats['op:'+op] += 1
            stats['len:'+str(len(cells))] += 1
            if len({grid[i] for i in cells}) != len(cells):
                stats['repeated'] += 1
        if all(len(u[0])>1 for u in groups):
            stats['no givens'] += 1
        if len(unique) < 500:
            answers = oracle(n,groups)
            assert answers
            if len(answers) == 1:
                assert got == answers[0] == grid
                unique.append((data,grid))
                stats['unique size '+str(n)] += 1
            else:
                stats['multiple'] += 1
        if (t+1)%500 == 0:
            print('random',t+1,'certified unique',len(unique),flush=True)
    assert len(unique)==500
    data = b'500\n' + b''.join(s for s,g in unique)
    answer = [x for s,g in unique for x in g]
    Path('scratch/certified.in').write_bytes(data)
    Path('scratch/certified.out').write_bytes((' '.join(map(str,answer))+'\n').encode())
    start = perf_counter()
    solution = solve(data)
    print('certified batch ms',round(1000*(perf_counter()-start),3))
    assert list(map(int,solution.split())) == answer
    assert solve(data) == solution
    print('random stats',dict(stats),flush=True)


def shuffle_examples():
    total = 0
    for inp in sorted(Path('kit/examples/input').glob('*.in')):
        lines = iter(inp.read_text().splitlines())
        t = int(next(lines))
        puzzles = []
        for _ in range(t):
            n = int(next(lines))
            groups = []
            left = n*n
            while left:
                fields = next(lines).split()
                op = fields.pop(1) if len(fields)>3 else ''
                cells = [int(r)*n+int(c) for r,c in zip(fields[1::2],fields[2::2])]
                left -= len(cells)
                groups.append((cells,op,int(fields[0])))
            puzzles.append((n,groups))
        target = (inp.parents[1]/'reference'/inp.with_suffix('.out').name).read_bytes()
        for _ in range(8):
            for n,groups in puzzles:
                rng.shuffle(groups)
                for cells,*rest in groups:
                    rng.shuffle(cells)
            data = str(t).encode()+b'\n'+b''.join(dump(*p) for p in puzzles)
            assert solve(data)==target
            total += t
    print('shuffled puzzles',total,flush=True)

if __name__=='__main__':
    Path('scratch').mkdir(exist_ok=True)
    check_tables()
    shuffle_examples()
    random_tests(int(sys.argv[1]) if len(sys.argv)>1 else 3000)
