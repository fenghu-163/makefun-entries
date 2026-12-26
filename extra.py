"""Independent checks for algebra, complete states and routing transitions."""
import itertools
from pathlib import Path
import random
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from check import load, room, save

mods = [load(s) for s in 'AB']
rng = random.Random(488391)


def unpack_step(points, rows, cols, torus):
    # Directly inspect every position in the expanded bounding rectangle.
    if not points:
        return set()
    result = set()
    ys, xs = zip(*points)
    rr = range(rows) if torus else range(max(0,min(ys)-1), min(rows,max(ys)+2))
    cc = range(cols) if torus else range(max(0,min(xs)-1), min(cols,max(xs)+2))
    for y in rr:
        for x in cc:
            total = sum(((r % rows, c % cols) if torus else (r,c)) in points
                        for r in range(y-1,y+2) for c in range(x-1,x+2))
            if total == 3 or (total == 4 and (y,x) in points):
                result.add((y,x))
    return result


def bits(live, width):
    return sum(1 << (r*(width+1)+c) for r,c in live)


def state(live,h,w,t,gens):
    start = bits(live,w)
    prev = 0
    for g in gens:
        for _ in range(g-prev):
            live = unpack_step(live,h,w,t)
        prev = g
        goal = bits(live,w)
        for m in mods:
            assert m.evolve(start,h,w,g,t) == goal, ('evolve', m.__name__,start,h,w,t,g)
            if h==3 and t:
                assert m.band(start,w,g) == goal, ('band', m.__name__,start,w,g)


def algebra():
    for c,d,k,b in itertools.product([0,1],repeat=4):
        parity = c^d^k^b
        a = ((c|d)^(k|b)) & parity
        alt = parity ^ (parity & ((c&d)|(k&b)))
        assert a == alt == (c+d+k+b == 1)


def transitions():
    checks = 0
    for h,w in [(499,501),(500,500),(63,4000),(64,4000),(4000,64)]:
        for n in (1599,1600,1601):
            for t in range(2):
                room()
                # Concentrate random points along the four corners and the center.
                pool = [(y%h,x%w) for y0,x0 in [(0,0),(h//2,w//2)]
                        for y in range(y0-16,y0+16) for x in range(x0-16,x0+16)]
                live = set(rng.sample(pool,n))
                assert len(live) == n
                g = 33 if n==1600 else (1 if n==1599 else 2)
                grid = bytearray((b'.'*w + b'\n') * h)
                for r,c in live:
                    grid[r*(w+1)+c] = 35
                data = f'{h} {w} {g} {t}\n'.encode() + grid
                for _ in range(g):
                    # Independent sparse scatter of inclusive 3x3 counts.
                    counts = {}
                    for r,c in live:
                        for y in range(r-1,r+2):
                            for x in range(c-1,c+2):
                                if t or (0<=y<h and 0<=x<w):
                                    k = (y%h,x%w)
                                    counts[k] = counts.get(k,0)+1
                    live = {k for k,v in counts.items() if v==3 or (v==4 and k in live)}
                s = sum(1000003*(r+1)+(c+1) for r,c in live)%(1<<64)
                for m in mods:
                    assert m.solve(data) == f'{len(live)} {s}\n'.encode(), (h,w,n,t,m.__name__)
                checks += 1
    return checks


if __name__ == '__main__':
    room()
    algebra()
    for t in range(2):
        for i in range(4096):
            if i%256==0:
                room()
            state({divmod(j,4) for j in range(12) if i>>j & 1},3,4,t,[0,1,2,5])
    for h,w in [(3,5),(3,17),(5,3),(7,11)]:
        for t in range(2):
            room()
            live = {divmod(i,w) for i in range(h*w) if rng.random()<0.38}
            state(live,h,w,t,[31,32,33,1500,1501,1601])
    stats = dict(truth_rows=16, exhaustive_3_by_4=2*4096*4,
                 cycle_boundary=4*2*6, band_states=4096*4+2*6, transitions=transitions())
    save('extra.json',stats)
    print(stats)

