"""Post-plan sensitivity test. Deliberately oversample difficult public boards."""
import random
import check as c

c.guard(True)
pool = []
for case in c.PUBLIC[2:]:
    inp, ref = c.paths(case)
    lines, answers = iter(inp.read_bytes().splitlines()), iter(ref.read_bytes().splitlines())
    for t in lines:
        c.guard()
        for _ in range(int(t)):
            h, w = map(int, next(lines).split())
            rows = [next(lines) for _ in range(h)]
            n = int(next(answers))
            if n == -1:
                grid = c.framed(rows)
                dist, _ = c.distances(grid, b''.join(grid).index(b'S'))
                if max(dist.values()) < 20:
                    continue
            elif n < 20:
                continue
            pool.append((rows, n))
print('Eligible public boards', len(pool))
rng = random.Random(8149307)
records = []
cells = 0
for transform in range(8):
    rng.shuffle(pool)
    for rows, n in pool:
        if transform & 1:
            rows = [bytes(col) for col in zip(*rows)]
        if transform & 2:
            rows = [row[::-1] for row in rows]
        if transform & 4:
            rows = rows[::-1]
        h, w = len(rows), len(rows[0])
        records.append((b'%d %d\n' % (h, w) + b'\n'.join(rows) + b'\n', n))
        cells += h*w
        if cells >= 2700000:
            break
    if cells >= 2700000:
        break
assert cells >= 2700000
rng.shuffle(records)
inp, out = c.paths(c.DEEP[0])
with inp.open('wb') as stream, out.open('wb') as ref:
    for j in range(95):
        block = records[len(records)*j//95:len(records)*(j+1)//95]
        stream.write(b'%d\n' % len(block))
        for data, n in block:
            stream.write(data)
            ref.write(b'%d\n' % n)
print('Cells', cells, 'boards', len(records), 'minimum MiB', c.LOW)
