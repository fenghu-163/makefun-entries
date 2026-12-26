"""Independent reverse coordinate BFS and reproducible stress files."""
import itertools
from pathlib import Path
from random import Random
import sys
from collections import deque, Counter

from bench import pin

# Generate legal moves geometrically, independently from any flat offsets.
MOVES = [(dy, dx) for dy in range(-2, 3) for dx in range(-2, 3)
         if dy * dy + dx * dx == 5]


def oracle(rows):
    h, w = len(rows), len(rows[0])
    seen = [bytearray(w) for _ in rows]
    for y, row in enumerate(rows):
        if 71 in row:
            x = row.index(71)
            break
    seen[y][x] = 1
    q = deque([(y, x, 0)])
    while q:
        i, j, d = q.popleft()
        for dy, dx in MOVES:
            y = i + dy
            x = j + dx
            if 0 <= y < h and 0 <= x < w and not seen[y][x]:
                if rows[y][x] == 83:
                    return d+1
                if rows[y][x] == 46:
                    seen[y][x] = 1
                    q.append((y, x, d+1))
    return -1


def snake(h, w):
    path = []
    span = (w - 4) // 2 * 2
    for i in range((h+2)//5):
        if i:
            path.append((5*i - 2, 1 if not i % 2 else span + 3))
        for j in range(span):
            path.append((5*i + 2*(j%2), span + 2 - j if i % 2 else 2+j))
    return path


def corridor(h, w, mode=0):
    path = snake(h, w)
    rows = [bytearray(b'#'*w) for _ in range(h)]
    for y, x in path:
        rows[y][x] = 46
    for pos, ch in ((0,83),(-1,71)):
        y, x = path[pos]
        rows[y][x] = ch
    if mode == 1:
        y, x = path[len(path)//2]
        rows[y][x] = 35
    elif mode == 2:
        rows[1][1] = rows[3][3] = rows[1][5] = 46
    elif mode == 3:
        rows = [bytearray(r) for r in zip(*rows)]
    return [bytes(r) for r in rows]


def sample(rng, h, w, blocked, kind='random'):
    a = bytearray(rng.choices((35,46), (blocked,1-blocked), k=h*w))
    s,g = rng.sample(range(h*w),2)
    if kind in ('corners','cut','gap','isolated'):
        s,g = 0,h*w-1
        if kind in ('cut','gap'):
            a[(h//2)*w:(h//2+2)*w] = b'#'*(2*w)
            if kind == 'gap':
                a[(h//2)*w + w//2] = 46
        if kind == 'isolated':
            a[g-2*w-1] = a[g-w-2] = 35
    a[s] = 83
    a[g] = 71
    return [bytes(a[i:i+w]) for i in range(0,h*w,w)]


def stress():
    rng = Random(832185)
    yield 'long', [corridor(100, 100-(i%8), (3 if i%2 else 0)) for i in range(32)]
    yield 'junction', [corridor(80+i%20, 85+i%15, 1+i%2) for i in range(36)]
    yield 'blocked', [sample(rng, 91, 93, rng.uniform(.40, .62)) for _ in range(40)]
    yield 'open', [sample(rng,100,100, rng.uniform(0,.06), 'corners') for _ in range(34)]
    yield 'unreachable', [sample(rng,89,95,.15,['cut','gap','isolated'][i%3]) for i in range(39)]
    yield 'max', [sample(rng,100,100,.24,'corners') for _ in range(50)]
    yield 'thin', [sample(rng,100,3+i%2,rng.uniform(0,.3),'corners') for i in range(50)]
    yield 'sparse', [sample(rng,93,80,rng.uniform(.68,.95)) for i in range(42)]


def save():
    root = Path('stress')
    for subdir in ('input','reference'):
        (root/subdir).mkdir(exist_ok=True,parents=True)
    for name, cases in stress():
        data = [str(len(cases)).encode()]
        ans = []
        for rows in cases:
            h,w = len(rows),len(rows[0])
            assert all(len(row)==w for row in rows)
            assert b''.join(rows).count(83)==b''.join(rows).count(71)==1
            data += [f'{h} {w}'.encode(), *rows]
            ans.append(oracle(rows))
        if name=='long':
            assert ans[0]==1938 and all(v > 1700 for v in ans)
        (root/'input'/f'{name}.in').write_bytes(b'\n'.join(data)+b'\n')
        (root/'reference'/f'{name}.out').write_bytes(('\n'.join(map(str,ans))+'\n').encode())
        print(name, len(ans), sum(len(r)*len(r[0]) for r in cases), min(ans),max(ans),ans.count(-1),flush=True)


def verify(path):
    ns = {'__name__':'test'}
    exec(compile(Path(path).read_bytes(),path,'exec'),ns)
    distance = ns['distance']
    rng = Random(891101)
    counts = Counter()

    def check(key, rows, answer=None):
        if answer is None:
            answer = oracle(rows)
        actual = distance(rows,len(rows[0]))
        assert actual==answer, (key,rows,actual,answer)
        counts[key] += 1

    for s,g in itertools.permutations(range(9),2):
        for free in itertools.product((35,46),repeat=7):
            v=iter(free)
            board=bytes(83 if i==s else 71 if i==g else next(v) for i in range(9))
            check('exhaustive 3x3', [board[:3],board[3:6],board[6:]])
    for h in range(3,101):
        for w in (3,4,5,6,7,8):
            for block in (0,.15,.5,.83):
                rows=sample(rng,h,w,block)
                ans=oracle(rows)
                check('strips', rows,ans)
                check('strips', list(map(bytes,zip(*rows))),ans)
    for _ in range(4200):
        h,w=rng.randint(3,37),rng.randint(3,43)
        check('random small',sample(rng,h,w,rng.random()))
    for _ in range(1350):
        h,w=rng.randint(20,100),rng.randint(20,100)
        rows=sample(rng,h,w,rng.choice((.2,.5,.63,.65,.66,.67,.75,.85,.95,rng.random())),
                    rng.choice(('random','corners','cut','gap','isolated')))
        ans=oracle(rows)
        check('random large',rows,ans)
        check('flipped', [row[::-1].translate(bytes.maketrans(b'SG',b'GS')) for row in rows[::-1]],ans)
    for h in range(12,101):
        w=rng.randint(12,100)
        for mode in range(4):
            check('corridors',corridor(h,w,mode))
    for root in (Path('kit/examples'),Path('stress')):
        for case in sorted((root/'input').glob('*.in')):
            data=case.read_bytes()
            answer=(root/'reference'/(case.stem+'.out')).read_bytes().strip()
            assert ns['solve'](data).encode().strip()==answer
            counts[str(root)] += int(data.splitlines()[0])
    print(counts, 'Total',sum(counts.values()),flush=True)


if __name__ == '__main__':
    pin()
    if sys.argv[1]=='save':
        save()
    else:
        verify(sys.argv[1])
