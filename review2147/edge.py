"""Fresh counterexamples sought independently of the frozen corpus."""
from itertools import product
import random


def run(t, gate):
    rng = random.Random(132816907)
    mods = t.modules()
    v = t.load('verify')
    counts = {'rings': 0, 'state_checks_per_version': 0}
    # Each column is a 3-bit word. Update from the three old populations
    # directly, with no cross-column arithmetic or reusable region.
    def check(cells, steps):
        w = len(cells)
        def bits(cols):
            return sum(((value >> y) & 1) << (j + (w + 1) * y)
                       for j, value in enumerate(cols) for y in range(3))
        x = bits(cells)
        last = 0
        for g in steps:
            for _ in range(g-last):
                pop = [n.bit_count() for n in cells]
                totals = [pop[j-1] + pop[j] + pop[(j+1) % w] for j in range(w)]
                cells = [7 if n == 3 else z if n == 4 else 0 for n,z in zip(totals,cells)]
            last = g
            truth = bits(cells)
            for tag, m in mods.items():
                assert m.band(x,w,g) == truth, (tag, x, w, g)
                assert m.evolve(x,3,w,g,1) == truth, (tag, x, w, g)
            counts['state_checks_per_version'] += 1
        counts['rings'] += 1

    # The 1+3 pair keeps its cells. An outside birth next to the full
    # member must invalidate reuse, including across the wrap seam.
    for w in (8, 13, 30, 31, 32, 63, 64, 65, 127):
        gate('ring ' + str(w))
        for pair in ([1,7], [7,4], [3,5], [5,3], [1,7,0,7], [2,7,0,7,7]):
            for shift in (0, 1, w-1):
                cols = pair + [0]*(w-len(pair))
                check(cols[shift:] + cols[:shift], (0,1,2,3,5,16,33,128))
        for _ in range(16):
            check([rng.randrange(8) for j in range(w)], (1,2,5,32,67))
    for tail in product((0,7), repeat=8):
        if counts['rings'] % 32 == 0:
            gate()
        check([1,7,*tail,0], (1,2,3,7,16,31))

    # Unused dimensions, different seeds, high/low density, a uniform band,
    # and a deliberately persistent partial. Independent nibble oracle.
    extra = {}
    for h,w,g,toroid,p in [(3,4837,6397,1,.3),(3,4969,6483,1,.45),
                             (3,4903,6457,1,0),(3,4891,6443,1,1),
                             (306,358,1291,1,.41),(375,523,1057,0,.34),
                             (53,62,18131,1,.39),(168,207,4091,0,.36),
                             (902,893,17,0,.43)]:
        gate('new ' + str(w))
        if p == 0:
            live = ((i,j) for j in range(w) if rng.random() < .37 for i in range(3))
        elif p == 1:
            live = [(0,0),(2,0),(1,w-1),(2,w-1)]
            live += [(i,j) for j in range(4,w-4) if rng.random() < .37 for i in range(3)]
        else:
            live = (divmod(j,w) for j in range(h*w) if rng.random() < p)
        data = v.render(h,w,g,toroid,live)
        expected = v.checked_reference(data)
        for tag, m in mods.items():
            gate()
            assert m.solve(data) == expected, (tag, w)
        extra[w] = dict(header=data.split(b'\n',1)[0].decode(),
                        sha256=t.digest(data), answer=expected.decode().strip())
    t.save('edge', dict(**counts, new=extra))
