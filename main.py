"""Simultaneous spreading on a bounded grid or torus."""
import os


FLOOR = bytes(i == 46 for i in range(256))
PORTALS = bytes(i in (10, 46) for i in range(256))
EMPTY = bytes(49 if i == 46 else 48 for i in range(256))


def walk(h, w, colors, steps, degree, wrap, grid):
    """FIFO for narrow paths. Only unprocessed cells can still receive a tie."""
    stride = w + 1
    if wrap:
        grid = grid.replace(b'\n', b'\n\n')
        stride += 1
    # Zero is closed, one is open. Negative sentinels redirect an edge
    # crossing, including a diagonal across both edges, to its real cell.
    floor = grid.translate(PORTALS if wrap else FLOOR)
    cells = list(floor)
    cells.extend([0] * (2 * stride + 2))
    if wrap:
        for y in range(-1, h + 1):
            for x in (range(-1, w + 1) if y in (-1, h) else (-1, w)):
                cells[y * stride + x] = -1 - (y % h * stride + x % w)

    counts = [0] * (colors + 1)
    queue = []
    for color in range(colors):
        p = grid.find(65 + color)
        while p >= 0:
            cells[p] = (steps + 1) * 8 + color
            queue.append(p)
            p = grid.find(65 + color, p + 1)

    offsets = (-1, 1, -stride, stride)
    if degree == 8:
        offsets += (stride + 1, stride - 1, 1 - stride, -1 - stride)

    # Build one byte per cell, with one bit per possible exit. Translate
    # the whole plane at once in each direction. Keep wrap portals enabled
    # here and inspect the actual destination only when we cross one.
    margin = b'\1' * (stride + 1) if wrap else b''
    plane = int.from_bytes(margin + floor + margin, 'little')
    exits = 0
    directions = [()]
    for bit, offset in enumerate(offsets):
        shift = offset * 8 - bit
        exits |= plane >> shift if shift > 0 else plane << -shift
        directions += [subset + (offset,) for subset in directions]
    size = len(floor) + 2 * len(margin) + stride + 1
    codes = exits.to_bytes(size, 'little')[len(margin):]
    for p in queue:
        stamp = cells[p]
        if not stamp:
            continue
        cells[p] = 0
        counts[stamp & 7] += 1
        if stamp < 16:
            continue
        claim = stamp - 8
        for offset in directions[codes[p]]:
            q = p + offset
            if other := cells[q]:
                if other < 0:
                    q = -1 - other
                    other = cells[q]
                if other == 1:
                    cells[q] = claim
                    queue.append(q)
                elif other != claim and other ^ claim < 8:
                    # Same arrival time, different low three bits. The
                    # cancelled queue entry will be skipped when reached.
                    cells[q] = 0
                    counts[-1] += 1
    return counts


def merge(bag, color, claim):
    bag[color] = bag[color] | claim if color in bag else claim


def solve(h, w, colors, steps, degree, wrap, grid):
    # Choose an engine by expected front width. Both honor the same step cap.
    if steps >= 96 and (degree == 4 or steps >= 2 * (h + w)):
        if grid.count(35) * 100 > 44 * h * w:
            return walk(h, w, colors, steps, degree, wrap, grid)

    # Cut across the shorter axis. Cardinal waves can also use column
    # cuts. Keeping full rows for diagonals lets the vertical shift carry
    # the horizontal expansion across the seam in the same step.
    if w > h:
        grid = b'\n'.join(grid[x::w + 1] for x in range(w)) + b'\n'
        h, w = w, h
    nx = (w + 32) // 64 if degree == 4 and w >= 128 and steps > 20 else 1
    tw = (w - 1) // nx + 1
    stride = tw + 1
    target = 4000 if nx > 1 else (6000 if w < 96 else 10000)
    bands = (h * stride - 1) // target + 1
    th = (h - 1) // bands + 1
    ny = (h - 1) // th + 1
    outside = ny * nx
    first = ((1 << (th * stride)) - 1) // ((1 << stride) - 1)
    top = (1 << tw) - 1
    counts = [0] * (colors + 1)
    active = []
    free = []
    edges = []
    if nx > 1:
        rows = grid.splitlines()
    for y in range(ny):
        height = min(h - y * th, th)
        for x in range(nx):
            i = len(free)
            width = min(w - x * tw, tw)
            if nx > 1:
                pad = b'\n' * (stride - width)
                tile = b''.join(row[x*tw:x*tw+width] + pad for row in rows[y*th:y*th+height])
            else:
                tile = grid[y*th*stride:(y+1)*th*stride]
            # Each LF supplies a zero guard bit between successive rows.
            free.append(int(tile.translate(EMPTY)[::-1], 2))
            left = i - 1 if x else (i + nx - 1 if wrap else outside)
            right = i + 1 if x + 1 < nx else (i - nx + 1 if wrap else outside)
            up = i - nx if y else (i + outside - nx if wrap else outside)
            down = i + nx if y + 1 < ny else (x if wrap else outside)
            lw = tw if x else w - tw * (nx - 1)
            uh = th if y else h - th * (ny - 1)
            edges.append((left, right, up, down, lw-1, width-1,
                          (uh-1) * stride, (height-1) * stride))

            for color in range(colors):
                letter = 65 + color
                p = tile.find(letter)
                if p < 0:
                    continue
                bits = 0
                for _ in range(64):
                    bits |= 1 << p
                    p = tile.find(letter, p + 1)
                    if p < 0:
                        break
                else:  # Dense seeds are cheaper to pack in one pass.
                    table = bytes(49 if b == letter else 48 for b in range(256))
                    bits = int(tile.translate(table)[::-1], 2)
                counts[color] += bits.bit_count()
                active.append((i, color, bits))

    free.append(0)  # Outside the board is permanently closed.
    bags = [{} for _ in free]
    for _ in range(steps):
        # Keep the open masks fixed throughout this phase. Coalesce claims
        # by color even if they crossed different cuts to reach a tile.
        for i, color, bits in active:
            left, right, up, down, ls, rs, us, ds = edges[i]
            side = bits << 1 | bits >> 1
            if nx > 1:
                if edge := bits & first:
                    if a := edge << ls & free[left]:
                        merge(bags[left], color, a)
                if a := bits >> rs & first & free[right]:
                    merge(bags[right], color, a)
            elif wrap:
                if edge := bits & first:
                    side |= edge << ls
                if edge := bits >> rs & first:
                    side |= edge
            if degree == 8:
                bits |= side
            if a := (side | bits << stride | bits >> stride) & free[i]:
                merge(bags[i], color, a)
            if edge := bits & top:
                if a := edge << us & free[up]:
                    merge(bags[up], color, a)
            if edge := bits >> ds:
                if a := edge & free[down]:
                    merge(bags[down], color, a)

        active = []
        for i, bag in enumerate(bags):
            if not bag:
                continue
            if len(bag) == 1:
                color, a = bag.popitem()
                free[i] ^= a
                counts[color] += a.bit_count()
                active.append((i, color, a))
                continue
            seen = tied = 0
            for a in bag.values():
                if seen:
                    tied |= seen & a
                    seen |= a
                else:
                    seen = a
            free[i] ^= seen
            counts[-1] += tied.bit_count()
            for color, a in bag.items():
                if tied:
                    a ^= a & tied
                if a:
                    counts[color] += a.bit_count()
                    active.append((i, color, a))
            bag.clear()
        if not active:
            break
    return counts


def run(data):
    pos = 0
    answers = []
    while pos < len(data):
        end = data.index(10, pos)
        h, w, c, k, d, r = map(int, data[pos:end].split())
        pos = end + 1 + h * (w + 1)
        answers.extend(solve(h, w, c, k, d, r, data[end+1:pos]))
    return '\n'.join(map(str, answers)) + '\n'


if __name__ == '__main__':
    name, = os.listdir('/input')
    with open('/input/' + name, 'rb') as f:
        result = run(f.read())
    with open('/output/' + name[:-3] + '.out', 'w', newline='\n') as f:
        f.write(result)
