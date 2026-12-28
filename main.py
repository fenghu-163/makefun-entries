"""Simultaneous spreading on a bounded grid or torus."""
import os


FLOOR = bytes(i == 46 for i in range(256))
ROADS = bytes(i not in (10, 35) for i in range(256))
PORTALS = bytes(i != 35 for i in range(256))
STRAIGHT = bytes(i == 6 for i in range(256))
EMPTY = bytes(49 if i == 46 else 48 for i in range(256))


def corridors(w, stride, steps, fronts, cells, codes, directions, colors):
    """Turn straight passage interiors into edges with an exact travel time."""
    # A code of 6 means that only west and east are traversable. Keep
    # sources and seam cells as vertices so no edge has an extra entrance.
    straight = bytearray(codes.translate(STRAIGHT))
    for x in (0, w - 1):
        straight[x::stride] = bytes(len(straight[x::stride]))
    events = {0: []}
    for color, seeds in fronts:
        for p in seeds:
            straight[p] = 0
            cells[p] = 1
            events[0].append((p, color))

    counts = [0] * (colors + 1)
    pending = {}
    while events:
        time = min(events)
        # Resolve all arrivals before sending anything out of a vertex.
        wave = []
        for p, color in events.pop(time):
            if cells[p] == 1:
                cells[p] = 2 + color
                wave.append(p)
            elif cells[p] and cells[p] != 2 + color:
                cells[p] = 0
                counts[-1] += 1
        for p in wave:
            if not cells[p]:
                continue
            color = cells[p] - 2
            cells[p] = 0
            counts[color] += 1
            if time == steps:
                continue
            for delta in directions[codes[p]]:
                q = p + delta
                if cells[q] < 0:
                    q = -1 - cells[q]
                if cells[q] != 1:
                    continue
                if not straight[q]:
                    events.setdefault(time + 1, []).append((q, color))
                    continue

                previous = pending.pop((p, delta), None)
                if previous is None:
                    end = straight.find(0, q) if delta == 1 else straight.rfind(0, 0, q+1)
                    length = abs(end - q)
                    pending[end, -delta] = length, time, color
                    arrival = time + length + 1
                    if arrival <= steps:
                        events.setdefault(arrival, []).append((end, color))
                else:
                    # The earlier front keeps its head start. Split the
                    # rest evenly, subject to the time left at either end.
                    length, start, other = previous
                    lead = min(length, time - start)
                    each, middle = divmod(length - lead, 2)
                    counts[other] += min(steps - start, lead + each)
                    counts[color] += min(steps - time, each)
                    if middle and steps - time > each:
                        counts[color if color == other else -1] += 1
    for length, start, color in pending.values():
        counts[color] += min(length, steps - start)
    return counts


def walk(h, w, colors, steps, degree, wrap, grid):
    """Advance narrow fronts by distance, grouping each layer by color."""
    stride = w + 1
    if wrap:
        grid = grid.replace(b'\n', b'\n\n')
        stride += 1
    # Zero is closed, one is open. Negative sentinels redirect an edge
    # crossing, including a diagonal across both edges, to its real cell.
    floor = grid.translate(PORTALS if wrap else ROADS)
    cells = list(floor)
    cells.extend([0] * (2 * stride + 2))
    if wrap:
        for y in range(-1, h + 1):
            for x in (range(-1, w + 1) if y in (-1, h) else (-1, w)):
                cells[y * stride + x] = -1 - (y % h * stride + x % w)

    # Each breadth-first layer consists of color runs in ascending order.
    # Tags 8..15 and 16..23 alternate, so a tie can only cancel a claim
    # in the next layer, never an owner still queued in the current layer.
    counts = [0] * (colors + 1)
    fronts = []
    for color in range(colors):
        seeds = []
        p = grid.find(65 + color)
        while p >= 0:
            cells[p] = 8 + color
            seeds.append(p)
            p = grid.find(65 + color, p + 1)
        if seeds:
            fronts.append((color, seeds))
            counts[color] = len(seeds)

    # Each byte indexes a tuple of available moves. For move j with
    # offset d, shift the floor plane by j - 8*d. Factor each quartet
    # into two pairs with the same shift difference.
    offsets = (-stride, -1, 1, stride)
    margin = b'\1' * (stride + 1) if wrap else b''
    plane = int.from_bytes(margin + floor + margin, 'little')
    row = 8 * stride
    pair = plane | plane << (row - 9)
    exits = pair << 9 | pair >> (row - 3)
    if degree == 8:
        offsets += (-stride - 1, -stride + 1, stride - 1, stride + 1)
        pair = plane | plane << 15
        exits |= pair << (row - 3) | pair >> (row + 1)
    directions = [()]
    for offset in offsets:
        directions += [subset + (offset,) for subset in directions]
    size = len(floor) + 2 * len(margin) + stride + 1
    codes = exits.to_bytes(size, 'little')[len(margin):]
    if codes.count(b'\6' * 8) * 80 > len(floor):
        return corridors(w, stride, steps, fronts, cells, codes, directions, colors)

    base = 16
    for _ in range(steps):
        following = []
        for color, front in fronts:
            claim = base + color
            queue = []
            for p in front:
                if not cells[p]:
                    continue
                cells[p] = 0
                for offset in directions[codes[p]]:
                    q = p + offset
                    if not (other := cells[q]):
                        continue
                    if other < 0:
                        q = -1 - other
                        other = cells[q]
                    if other == 1:
                        cells[q] = claim
                        queue.append(q)
                    elif base <= other < claim:
                        cells[q] = 0
                        counts[other - base] -= 1
                        counts[-1] += 1
            if queue:
                counts[color] += len(queue)
                following.append((color, queue))
        if not following:
            break
        fronts = following
        base = 24 - base
    return counts


def merge(bag, color, claim):
    bag[color] = bag[color] | claim if color in bag else claim


def transpose(h, w, grid):
    return w, h, b'\n'.join([grid[x::w + 1] for x in range(w)]) + b'\n'


def solve(h, w, colors, steps, degree, wrap, grid):
    # Dense walls need not mean narrow passages. Estimate the number
    # of open 2x2 squares and check both ends for larger open spaces.
    if steps >= 54:
        start = (h // 2 - 4) * (w + 1)
        sample = grid[start:start + 8 * (w + 1)]
        floor = int.from_bytes(sample.translate(FLOOR), 'little')
        pairs = floor & (floor >> 8)
        row = 8 * (w + 1)
        squares = (pairs & (pairs >> row)).bit_count()
        # Only scan the whole grid for walls if this sample looks narrow.
        walls = grid.count(35) if 5 * squares < 7 * w else 0
        band = 5 * (w + 1)
        if (100 * walls > 44 * h * w
                and max(grid[:band].count(46), grid[-band:].count(46)) < 4 * w):
            vertical = (floor & (floor >> row)).bit_count()
            horizontal = pairs.bit_count()
            linear = max(vertical, horizontal) > 2 * min(vertical, horizontal)
            # Diagonal moves can connect parallel passages through corners.
            maze = not squares and (linear or 2 * walls >= h * w)
            long_walk = steps >= 2 * (h + w) and 20 * squares < w
            if degree == 4 or maze or long_walk:
                if vertical > 2 * horizontal:
                    h, w, grid = transpose(h, w, grid)
                return walk(h, w, colors, steps, degree, wrap, grid)

    # Cut across the shorter axis. Cardinal waves can also use column
    # cuts. Keeping full rows for diagonals lets the vertical shift carry
    # the horizontal expansion across the seam in the same step.
    if w > h:
        h, w, grid = transpose(h, w, grid)
    # A high density of sources favors fewer, larger tiles. Sampling
    # affects the tiling only. All seeds are packed below.
    dense = len(grid[::8].translate(None, b'.#\n')) >= 10
    cardinal = degree == 4
    split = cardinal and w >= 145 and steps > 95 and not dense
    check_sides = split or wrap
    nx = (w + 32) // 64 if split else 1
    tw = (w - 1) // nx + 1
    stride = tw + 1
    if dense:
        target = 18000
    elif split or w < 145:
        target = 3800 if split else 4000
    else:
        target = min(12000, 65 * w)
    bands = (h * stride - 1) // target + 1
    th = (h - 1) // bands + 1
    ny = (h - 1) // th + 1
    outside = ny * nx
    first = ((1 << (th * stride)) - 1) // ((1 << stride) - 1) if check_sides else 0
    top = (1 << tw) - 1
    last = first << (tw - 1)
    sides = first | last
    counts = [0] * (colors + 1)
    active = []
    free = []
    edges = []
    tables = {}
    if nx > 1:
        rows = grid.splitlines()
    for y in range(ny):
        height = min(h - y * th, th)
        for x in range(nx):
            i = len(free)
            width = min(w - x * tw, tw)
            if nx > 1:
                pad = b'\n' * (stride - width)
                start = x * tw
                strip = rows[y*th:y*th+height]
                tile = pad.join([row[start:start+width] for row in strip]) + pad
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
            right_edge = last if width == tw else first << (width - 1)
            borders = sides if width == tw else first | right_edge
            edges.append((left, right, up, down, lw-1, width-1,
                          (uh-1) * stride, (height-1) * stride, right_edge, borders))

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
                    if letter not in tables:
                        tables[letter] = bytes(49 if b == letter else 48 for b in range(256))
                    bits = int(tile.translate(tables[letter])[::-1], 2)
                counts[color] += bits.bit_count()
                active.append((i, color, bits))

    free.append(0)  # Outside the board is permanently closed.
    bags = [{} for _ in free]
    for _ in range(steps):
        # Keep the open masks fixed throughout this phase. Coalesce claims
        # by color even if they crossed different cuts to reach a tile.
        for i, color, bits in active:
            left, right, up, down, ls, rs, us, ds, right_edge, borders = edges[i]
            if cardinal:
                # The net shifts are +1, +stride, -stride and -1.
                diagonal = bits | bits << tw
                wave = diagonal << 1 | diagonal >> stride
            else:
                wave = bits << 1 | bits >> 1
            if check_sides and bits & borders:
                if edge := bits & first:
                    if not split:
                        wave |= edge << ls
                    elif a := edge << ls & free[left]:
                        merge(bags[left], color, a)
                if edge := bits & right_edge:
                    if not split:
                        wave |= edge >> rs
                    elif a := edge >> rs & free[right]:
                        merge(bags[right], color, a)
            if not cardinal:
                bits |= wave
                wave |= bits << stride | bits >> stride
            if a := wave & free[i]:
                bag = bags[i]
                bag[color] = bag[color] | a if color in bag else a
            if edge := bits & top:
                if a := edge & (free[up] >> us):
                    merge(bags[up], color, a << us)
            if bits.bit_length() > ds:
                if a := bits >> ds & free[down]:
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
                    if overlap := seen & a:
                        tied = tied | overlap if tied else overlap
                    seen |= a
                else:
                    seen = a
            free[i] ^= seen
            if tied:
                counts[-1] += tied.bit_count()
            for color, a in bag.items():
                if tied and (loss := a & tied):
                    a ^= loss
                    if not a:
                        continue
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
    inputs = os.getenv('MAKEFUN_INPUT_DIR', '/input')
    outputs = os.getenv('MAKEFUN_OUTPUT_DIR', '/output')
    name, = os.listdir(inputs)
    with open(os.path.join(inputs, name), 'rb') as f:
        result = run(f.read())
    with open(os.path.join(outputs, name[:-3] + '.out'), 'w', newline='\n') as f:
        f.write(result)
