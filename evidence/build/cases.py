"""Deterministic synthetic inputs covering the families described by the organizer."""
from random import Random
from math import hypot


def matrix(n, kind, rng):
    d = [[0]*n for _ in range(n)]
    points = [(rng.randrange(100000),rng.randrange(100000)) for _ in range(n)]
    if kind == 'cluster':
        points = [((i%3)*300000 + x//80, y//80) for i,(x,y) in enumerate(points)]
    if kind == 'tree':
        for i in range(1,n):
            parent, w = rng.randrange(i), rng.randrange(50001)
            for j in range(i):
                d[i][j] = d[j][i] = d[parent][j] + w
    else:
        for i, (x,y) in enumerate(points):
            for j,(a,b) in enumerate(points[:i]):
                if kind == 'heavy': w = rng.randint(900000,1000000)
                elif kind == 'tiny': w = rng.randint(0,2)
                elif kind == 'small': w = rng.randint(1,10)
                elif kind == 'line': w = abs(x-a)
                elif kind == 'flat': w = 1000000
                elif kind == 'zero': w = 0
                elif kind == 'planted': w = 0 if i-j in (1,n-1) else rng.randint(1,1000000)
                elif kind == 'cycle': w = rng.randint(0,1000) if i-j in (1,n-1) else rng.randint(1001,1000000)
                elif kind in ('plane','cluster'): w = round(hypot(x-a,y-b))
                elif kind == 'star': w = x+a
                elif kind == 'binary': w = rng.randrange(2)
                elif kind == 'bipartite': w = (i%2 == j%2)*1000
                elif kind == 'groups': w = (i//4 != j//4)*100000
                elif kind == 'split': w = int((i < n//2+1) == (j < n//2+1))
                elif kind == 'random': w = rng.randint(0,1000000)
                else: raise ValueError(kind)
                d[i][j] = d[j][i] = w
    order = list(range(n))
    rng.shuffle(order)
    return [[d[i][j] for j in order] for i in order]


def pack(matrices):
    lines = [str(len(matrices))]
    for d in matrices:
        lines.append(str(len(d)))
        lines.extend(' '.join(map(str,row)) for row in d)
    return ('\n'.join(lines)+'\n').encode()


def suite(seed=26842):
    rng = Random(seed)
    families = ('random','heavy','plane','cluster','small','tiny','tree','line','cycle','flat','zero','planted')
    orders = [[16], [16,14,12,11,9,8,6,4,3], [16,12,9,8,6,5,4], [16,13,10,8,7,6,5,3],
              [15,14,12,8,7,5,3], [15,13,12,7,5,3], [14,13,12,11,9,8,7,6,5,4,3],
              [14,12,10,9,7,6,4,3], [13,11,9,7,5,3], [12]+[3+i%8 for i in range(31)]]
    for i, sizes in enumerate(orders):
        yield [matrix(n, families[i%6] if not k else families[(3*i+k)%12], rng)
               for k,n in enumerate(sizes)]
