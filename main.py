"""Exact one-cell Rush Hour distances. Only one axis needs explicit moves."""
import os


# A lane has at most six poses: two length-two cars sharing two empty
# cells. Their order never changes. Build tables once per length pattern.
LANES = {}


def lane(lengths):
    if lengths in LANES:
        return LANES[lengths]
    poses = [()]
    for j in range(len(lengths)):
        stop = 7 - sum(lengths[j:])
        poses = [p + (x,) for p in poses
                 for x in range(p[-1] + lengths[j-1] if j else 0, stop)]
    masks = [sum(((1 << n)-1) << x for x, n in zip(p, lengths)) for p in poses]
    edges = []
    pushes = [[] for _ in range(6)]
    codes = []
    for i, p in enumerate(poses):
        # Unary displacement from the left-packed pose. XOR popcount
        # measures total distance (one 4-bit field, or two 2-bit fields).
        code = sum(((1 << (x-poses[0][j]))-1) << (2*j) for j, x in enumerate(p))
        codes.append(code)
        edges.append([(t, (m & ~masks[i]).bit_length()-1, m ^ masks[i])
                      for t, m in enumerate(masks)
                      if sum(abs(a-b) for a,b in zip(p, poses[t])) == 1])
        for x in range(6):
            choices = []
            # A perpendicular car will enter x. Enumerate the possible
            # numbers k of cars left of x, even if x starts out vacant.
            for k in range(len(p)+1):
                if sum(lengths[:k]) > x or sum(lengths[k:]) > 5-x:
                    continue
                q = list(p)
                sweep = 0
                for j in range(k-1, -1, -1):
                    q[j] = min(p[j], x-sum(lengths[j:k]))
                    for cell in range(q[j], p[j]):
                        sweep |= 1 << cell
                for j in range(k, len(p)):
                    q[j] = max(p[j], x+1+sum(lengths[k:j]))
                    for cell in range(p[j]+lengths[j], q[j]+lengths[j]):
                        sweep |= 1 << cell
                choices.append((sweep, poses.index(tuple(q)), sum(abs(a-b) for a,b in zip(p,q))))
            pushes[x].append(choices)
    clear = [min((d for _,_,d in ways), default=99) for ways in pushes[2]]
    result = poses, masks, edges, pushes, codes, clear
    LANES[lengths] = result
    return result


# Spread lane occupancy into the first column of a bit board.
SPREAD = [sum(1 << (6*r) for r in range(6) if m >> r & 1) for m in range(64)]


def solve(board):
    a = board.index(65) - 12
    if board[14+a:18].count(46) == 4-a:
        return 4-a
    lines = [[] for _ in range(12)]
    horizontal = 0
    for letter in set(board) - {46}:
        first = board.index(letter)
        r, c = divmod(first, 6)
        n = board.count(letter)
        if board.rindex(letter) - first < 3:
            if r == 2 and c > a:
                return -1
            lines[r].append((c, n))
            horizontal |= ((1 << n)-1) << first
        else:
            lines[6+c].append((r, n))

    layout = []
    start = 0
    poses = []
    free = []
    h = v = 1
    for i, cars in enumerate(lines):
        cars.sort()
        data = lane(tuple(n for _,n in cars))
        p = data[0].index(tuple(x for x,_ in cars))
        start |= p << (3*i)
        layout.append(data)
        poses.append(p)
        free.append(63 ^ data[1][p])

    # Sometimes every blocker can be moved the minimum possible distance
    # immediately. These shifts are in distinct columns and commute.
    direct = 4-a
    for c in range(a+2, 6):
        i = c+6
        if free[i] & 4:
            continue
        d = layout[i][5][poses[i]]
        for sweep, _, steps in layout[i][3][2][poses[i]]:
            if d == steps and not (SPREAD[sweep] << c) & horizontal:
                direct += d
                break
        else:
            break
    else:
        return direct

    # Grow a superset of each lane's reachable poses. Independently
    # possible vacancies need not coexist, so rejection here is safe.
    reach = [{p} for p in poses]
    changed = True
    while changed:
        changed = False
        for i, data in enumerate(layout):
            seen = reach[i]
            if len(seen) == len(data[0]):
                continue
            base, bit = (6, 1<<i) if i < 6 else (0, 1<<(i-6))
            for k in tuple(seen):
                for j, x, _ in data[2][k]:
                    if j not in seen and free[base+x] & bit:
                        seen.add(j)
                        free[i] |= 63 ^ data[1][j]
                        changed = True
    target = layout[2][0]
    if not any(target[j][-1] == 4 for j in reach[2]):
        return -1

    # A must advance to 4. On its final slide columns 3,4,5 are all
    # free of vertical cars. Distances to these independent conditions
    # form a consistent potential, so all reweighted edges cost >= 0.
    penalty = [(0,)*6] * 12
    penalty[2] = [4-p[-1] for p in target]
    for i in (9, 10, 11):
        penalty[i] = layout[i][5]
    cost = sum(penalty[i][p] for i,p in enumerate(poses))

    # Search the axis with fewer combinations. In bit-board coordinates
    # its lanes are columns. The other (passive) lanes are rows.
    for i in range(6):
        h *= len(reach[i])
        v *= len(reach[i+6])
    active = 0 if h < v else 6
    passive = 6 - active
    cut = code = occupied = 0
    drivers = []
    for col in range(6):
        p = passive+col
        code |= layout[p][4][poses[p]] << (6*col)
        if len(layout[p][0]) == 5:
            cut |= 4 << (6*col)
        i = active+col
        occupied |= SPREAD[layout[i][1][poses[i]]] << col
        if len(reach[i]) == 1:
            continue
        shift = 3*i
        table = [[] for _ in layout[i][0]]
        crossings = {}
        for k in reach[i]:
            for j, row, flip in layout[i][2][k]:
                if j not in reach[i]:
                    continue
                p = passive+row
                if row not in crossings:
                    mapped = []
                    codes = layout[p][4]
                    for b, choices in enumerate(layout[p][3][col]):
                        opts = []
                        for sweep, t, d in choices:
                            delta = penalty[p][t]-penalty[p][b]
                            opts.append((sweep << (6*row), (t-b) << (3*p), d+delta,
                                         (codes[t]^codes[b]) << (6*row), delta))
                        mapped.append(opts)
                    crossings[row] = mapped
                weight = 1+penalty[i][j]-penalty[i][k]
                table[k].append(((j-k) << shift, SPREAD[flip] << col, weight, 3*p, crossings[row]))
        drivers.append((shift, table))
    if active:
        # Vertical drivers. A can finish as soon as its path is empty.
        goal = [(63 ^ ((1 << (p[-1]+2))-1)) << 12 for p in target]
    else:
        goal = [-1 if p[-1] < 4 else 0 for p in target]

    # A passive adjustment costs at most four slides. Together with
    # one active slide the reweighted increment is at most ten.
    ph = sum(penalty[i][poses[i]] for i in range(passive, passive+6))
    best = {start: cost}
    labels = {}
    buckets = [[] for _ in range(16)]
    buckets[cost & 15].append((start, occupied, code, ph))
    waiting = 1
    while waiting:
        bucket = buckets[cost & 15]
        if not bucket:
            cost += 1
            continue
        state, occupied, code, ph = bucket.pop()
        waiting -= 1
        if best[state] != cost:
            continue
        if not occupied & goal[(state >> 6) & 7]:
            return cost

        # Group states that can interconvert by passive slides alone.
        # Only a lone length-two car can fit either side of the same
        # obstacle (at index 2 or 3). Its third unary bit selects a side.
        key = occupied | ((code & cut & (occupied | (occupied>>1))) << 36)
        here = cost-ph
        prev = labels.get(key)
        if prev:
            for pc, pg in prev:
                if pg + (pc ^ code).bit_count() <= here:
                    break
            else:
                prev.append((code, here))
                prev = None
            if prev:
                continue
        else:
            labels[key] = [(code, here)]
        for shift, table in drivers:
            for step, flip, weight, row, mapped in table[(state >> shift) & 7]:
                for sweep, extra, pay, update, delta in mapped[(state >> row) & 7]:
                    if sweep & occupied:
                        continue
                    child = state + step + extra
                    new = cost + weight + pay
                    if new < best.get(child, 1 << 50):
                        best[child] = new
                        buckets[new & 15].append((child, occupied ^ flip, code ^ update, ph+delta))
                        waiting += 1
    return -1


def batch(data):
    rows = data.splitlines()
    return ''.join(str(solve(b''.join(rows[i:i+6]))) + '\n'
                   for i in range(1, len(rows), 6))


if __name__ == '__main__':
    src = os.getenv('MAKEFUN_INPUT_DIR', '/input')
    dst = os.getenv('MAKEFUN_OUTPUT_DIR', '/output')
    name = os.listdir(src)[0]
    with open(os.path.join(src, name), 'rb') as f:
        answers = batch(f.read())
    with open(os.path.join(dst, name[:-3] + '.out'), 'w', newline='\n') as f:
        f.write(answers)
