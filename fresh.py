"""New diagnostics from the published file sizes. No solver is consulted."""
import itertools
import random
import check as c

SIZES = [(90, 9299, 2694034), (90, 9405, 2693718), (97, 8972, 2699646),
         (94, 9184, 2718300), (100, 8961, 2749773), (99, 8254, 2672051),
         (95, 8883, 2727089), (98, 9376, 2650124), (95, 9392, 2724099),
         (93, 8808, 2654024)]


def shapes(r, groups, count, cells):
    # Choose groups of small, large and mixed boards. Correct the final
    # four mixed shapes so the total cell budget matches exactly.
    n_large = groups // 3
    n_small = round((count * 18.5**2 + n_large * 30 * 210 - cells) / (160 * 170))
    n_mix = groups - n_small - n_large
    mixed = list(itertools.product(range(12, 26), repeat=2))
    sums = {a*b + x*y: [(a, b), (x, y)] for (a, b), (x, y) in itertools.product(mixed, repeat=2)}
    while True:
        small = [r.randint(140, 200) for _ in range(n_small)]
        large = [r.randint(20, 40) for _ in range(n_large)]
        total = count - sum(small) - sum(large)
        mix = [total*(i+1)//n_mix - total*i//n_mix for i in range(n_mix)]
        for _ in range(n_mix*3):
            a, b = r.sample(range(n_mix), 2)
            d = min(r.randrange(60), mix[a]-20, 200-mix[b])
            mix[a] -= d
            mix[b] += d
        assert 20 <= min(mix) <= max(mix) <= 200
        shapes = [[(r.randint(lo, hi), r.randint(lo, hi)) for _ in range(k)]
                  for sizes, lo, hi in ((small, 12, 15), (large, 22, 25), (mix, 12, 25))
                  for k in sizes]
        del shapes[-1][-4:]
        gap = cells - sum(h*w for group in shapes for h, w in group)
        valid = [s for s in sums if gap-s in sums]
        if valid:
            s = r.choice(valid)
            shapes[-1].extend(sums[s] + sums[gap-s])
            r.shuffle(shapes)
            return shapes


def draw(r, h, w, kind):
    if kind < 2:
        p = r.uniform(.02, .09) if kind == 0 else r.uniform(.11, .30)
        rows = [bytearray(35 if r.random() < p else 46 for _ in range(w)) for _ in range(h)]
    elif kind == 2:
        rows = [bytearray(b'.' * w) for _ in range(h)]
        for y in range(r.randint(1, 3), h, r.randint(2, 5)):
            rows[y] = bytearray(b'#' * w)
            for x in r.sample(range(w), r.randint(1, 4)):
                rows[y][x] = 46
        if r.randrange(2):
            rows = [bytearray(col) for col in zip(*rows)]
            h, w = w, h
    else:
        rows = [bytearray(b'#' * w) for _ in range(h)]
        stack = [(r.randrange(h), r.randrange(w))]
        while stack:
            a, b = stack[-1]
            rows[a][b] = 46
            options = [(y, x) for y, x in ((a-2,b), (a+2,b), (a,b-2), (a,b+2))
                       if 0 <= y < h and 0 <= x < w and rows[y][x] == 35]
            if options:
                y, x = r.choice(options)
                rows[(a+y)//2][(b+x)//2] = 46
                stack.append((y, x))
            else:
                stack.pop()
        for _ in range(r.randint(0, h*w//9)):
            rows[r.randrange(h)][r.randrange(w)] = 46
    mirror = r.randrange(10)
    if mirror in (0, 1):
        for row in rows:
            row[w-w//2:] = row[:w//2][::-1]
    if mirror in (1, 2):
        rows[h-h//2:] = rows[:h//2][::-1]
    return [bytes(row) for row in rows]


def board(r, h, w, kind, unreachable, used):
    while True:
        rows = draw(r, h, w, kind)
        grid = c.framed(rows)
        stride = len(grid[0])
        flat = b''.join(grid)
        ice = [i for i, v in enumerate(flat) if v == 46]
        if len(ice) < 20:
            continue
        start = r.choice(ice)
        passed, stops = c.distances(grid, start)
        far = max(passed.values())
        if far > 30:
            continue
        if unreachable:
            goals = [x for x in ice if x not in passed]
            n = -1
        elif far >= 5:
            n = far if r.randrange(3) == 0 else r.randint(5, far)
            goals = [x for x in passed if passed[x] == n]
            if r.randrange(2):
                goals = [x for x in goals if x not in stops] or goals
        else:
            continue
        if not goals:
            continue
        buf = bytearray(flat)
        buf[start], buf[r.choice(goals)] = 83, 71
        spec = f'{len(rows)} {stride-2}\n'.encode()
        data = spec + b''.join(buf[i+1:i+stride-1] + b'\n' for i in range(stride, len(buf)-stride, stride))
        fingerprint = c.sha(data)
        if fingerprint not in used:
            used.add(fingerprint)
            return data, n


if __name__ == '__main__':
    c.WORK.mkdir(exist_ok=True)
    used = set()
    for i, (name, size) in enumerate(zip(c.FRESH, SIZES)):
        free = c.guard(True)
        r = random.Random(415900 + i)
        weights = [r.randint(12, 38) for _ in range(4)]
        groups = shapes(r, *size)
        unreachable = r.uniform(.23, .36)
        inp, out = c.paths(name)
        with inp.open('wb') as stream, out.open('wb') as ref:
            for group in groups:
                c.guard()
                stream.write(b'%d\n' % len(group))
                for h, w in group:
                    kind = r.choices(range(4), weights=weights)[0]
                    raw, n = board(r, h, w, kind, r.random() < unreachable, used)
                    stream.write(raw)
                    ref.write(b'%d\n' % n)
        print(name, size, len(used), free, c.LOW, flush=True)
