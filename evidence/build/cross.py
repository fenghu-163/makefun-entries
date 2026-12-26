"""Force both representations, including both corridor modes, regardless of heuristic."""
from verify import oracle, sample, pin, Path, Random, itertools
from collections import Counter

pin()
code=Path('entry/main.py').read_text()
ns={'__name__':'test'}
assert 'if size > 1000 and' in code
exec(code.replace('if size > 1000 and','if False and'),ns)
count=Counter()
def cross(rows, ans=None):
    w=len(rows[0])
    p=(w+2)|1
    board=(b'#'*(p-w)).join(rows)
    s,g=board.index(83),board.index(71)
    if ans is None:
        ans=oracle(rows)
    got=[ns['distance'](rows,w)]
    got.extend(ns['corridor'](board,p,x,y,prune) for x,y in ((s,g),(g,s)) for prune in (False,True))
    assert got==[ans]*5,(rows,ans,got)
    count['unreachable' if ans==-1 else 'reachable'] += 1

for s,g in itertools.permutations(range(9),2):
    for free in itertools.product((35,46),repeat=7):
        v=iter(free)
        board=bytes(83 if i==s else 71 if i==g else next(v) for i in range(9))
        cross([board[:3],board[3:6],board[6:]])

rng=Random(234359)
for i in range(4000):
    h,w=rng.randint(3,45),rng.randint(3,45)
    rows=sample(rng,h,w,rng.uniform(0,.9))
    cross(rows)
for root in (Path('kit/examples'),Path('stress')):
    for f in (root/'input').glob('*.in'):
        lines=iter(f.read_bytes().splitlines())
        ref=iter(map(int,(root/'reference'/(f.stem+'.out')).read_bytes().splitlines()))
        for i in range(int(next(lines))):
            h,w=map(int,next(lines).split())
            cross([next(lines) for _ in range(h)],next(ref))
print(count, sum(count.values()),'boards',sum(count.values())*5, 'forced calls')
