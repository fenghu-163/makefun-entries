"""Reproducible cross-checks. Run python3 -B verify.py [kit/examples]."""
from itertools import permutations, product
from pathlib import Path
from random import Random
import runpy
import sys


program = runpy.run_path(str(Path(__file__).with_name('main.py')))
tour = program['tour']
halfway = program['halfway']
solve = program['solve']


def brute(d):
    return min(sum(d[p[i-1]][v] for i, v in enumerate(p))
               for order in permutations(range(1, len(d))) for p in [(0,) + order])


def forward(d):
    """Relax every reachable subset forward, keeping city 0 fixed."""
    n = len(d)
    end = (1 << (n - 1)) - 1
    rows = [[10**9]*n for _ in range(end + 1)]
    rows[0][0] = 0
    for s, row in enumerate(rows):
        for i, v in enumerate(row):
            if v == 10**9:
                continue
            left = end ^ s
            while left:
                bit = left & -left
                j = bit.bit_length()
                new = v + d[i][j]
                out = rows[s | bit]
                if out[j] > new:
                    out[j] = new
                left ^= bit
    return min(w + d[i][0] for i, w in enumerate(rows[-1]))


def random_graph(n, kind, r):
    points = [(r.randrange(999), r.randrange(999)) for _ in range(n)]
    centers = [r.randrange(3) for _ in range(n)]
    d = [[0]*n for _ in range(n)]
    for i, (x, y) in enumerate(points):
        v = r.randrange(i or 1)
        length = r.randrange(25)
        for j, (a, b) in enumerate(points[:i]):
            if kind == 'tree':
                w = length + d[v][j]
            elif kind == 'planted':
                w = int(i-j not in (1, n-1))*r.randint(1, 1000000)
            elif kind == 'line':
                w = abs(x - a)
            elif kind == 'heavy':
                w = r.randint(900000, 1000000)
            elif kind == 'tiny':
                w = r.randint(0, 2)
            elif kind == 'small':
                w = r.randint(1, 10)
            elif kind == 'constant':
                w = 1000000
            elif kind == 'additive':
                w = x + a
            elif kind == 'cluster':
                w = round(((x - a + (centers[i]-centers[j])*350000)**2 + (y-b)**2)**0.5)
            elif kind == 'islands':
                w = r.randrange(10) + (r.randrange(5000, 1000000) if centers[i] != centers[j] else 0)
            elif kind == 'plane':
                w = round(((x-a)**2 + (y-b)**2)**0.5)
            elif kind == 'random':
                w = r.randint(0, 1000000)
            elif kind == 'split':
                w = int((i < n//2+1) == (j < n//2+1))
            else:
                raise ValueError(kind)
            d[i][j] = d[j][i] = w
    ids = list(range(n))
    r.shuffle(ids)
    return [[d[i][j] for j in ids] for i in ids]


def check():
    r = Random(734672)
    counts = dict(exhaustive=0, permutations=0, forward=0, relabeled=0)
    for n, alphabet in [(3, (0, 1, 1000000)), (4, (0, 1, 1000000)), (5, (0, 1))]:
        d = [[0]*n for _ in range(n)]
        for weights in product(alphabet, repeat=n*(n-1)//2):
            it = iter(weights)
            for i in range(n):
                for j in range(i):
                    d[i][j] = d[j][i] = next(it)
            assert tour(d) == brute(d), d
            counts['exhaustive'] += 1

    families = 'random heavy small tiny cluster islands line tree planted constant additive plane split'.split()
    for n in range(3, 17):
        repetitions = 12 if n < 9 else 4 if n < 12 else 1
        for kind in families:
            for _ in range(repetitions):
                d = random_graph(n, kind, r)
                if n <= 8:
                    expected = brute(d)
                    counts['permutations'] += 1
                else:
                    expected = forward(d)
                    counts['forward'] += 1
                actual = tour(d)
                assert actual == expected, (n, kind, d, expected, actual)
                ids = list(range(n))
                r.shuffle(ids)
                assert tour([[d[i][j] for j in ids] for i in ids]) == expected
                counts['relabeled'] += 1
                if kind == 'random' or n <= 9:
                    assert halfway(d) == expected
    # The optimum is two same-side edges. This also stresses the DP fallback.
    for n in (12, 14, 16):
        assert tour(random_graph(n, 'split', r)) == 2
    extreme = random_graph(16, 'constant', r)
    extreme[1][0] = extreme[0][1] = 0
    assert tour(extreme) == 15000000
    print(counts)

    if len(sys.argv) == 2:
        public = Path(sys.argv[1])
        for path in sorted((public/'input').glob('*.in')):
            data = path.read_bytes()
            answer = (public/'reference'/path.with_suffix('.out').name).read_bytes()
            assert solve(data) == solve(data) == answer
            print(path.name, len(answer.splitlines()), 'answers match')


if __name__ == '__main__':
    check()
