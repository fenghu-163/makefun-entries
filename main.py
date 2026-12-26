"""Exact one-cell Rush Hour distances. Only one axis needs explicit moves."""
import os


# Spread lane occupancy into the first column of a bit board.
SPREAD = [sum(1 << (6*r) for r in range(6) if m >> r & 1) for m in range(64)]
ZERO = (0,) * 6
LANES = {}


class Lane:
    """All placements of one ordered list of lengths, shared across puzzles."""

    def __init__(self, lengths):
        self.lengths = lengths
        ps = [()]
        for j in range(len(lengths)):
            limit = 7 - sum(lengths[j:])
            ps = [prefix + (x,) for prefix in ps
                  for x in range(prefix[-1]+lengths[j-1] if j else 0, limit)]
        self.poses = ps
        self.masks = [sum(((1 << n)-1) << x for x, n in zip(p, lengths)) for p in ps]

        # A unary field for each displacement from the left-packed pose.
        # One vehicle gets four bits. Two vehicles need at most two each.
        self.codes = [sum(((1 << (x-ps[0][j]))-1) << (2*j)
                          for j, x in enumerate(p)) for p in ps]
        self.edges = []
        for i, mask in enumerate(self.masks):
            moves = []
            for j, dest in enumerate(self.masks):
                if (self.codes[i] ^ self.codes[j]).bit_count() == 1:
                    moves.append((j, (dest & ~mask).bit_length()-1, dest ^ mask))
            self.edges.append(moves)

        # Minimum displacement to leave the exit row clear, measured
        # independently of cross traffic. A permanently blocked lane is
        # rejected by the reachability test before its weights are used.
        clear = [code for code, mask in zip(self.codes, self.masks) if not mask & 4]
        self.clearance = [min(((c ^ t).bit_count() for t in clear), default=0)
                          for c in self.codes]
        self.finish = [4 - p[-1] for p in ps if p]
        self.projections = {}
        self.tables = {}

    def potential(self, index):
        if index == 2:
            return self.finish
        return self.clearance if index >= 9 else ZERO

    def project(self, x):
        """Nearest pose for each possible split around a new obstruction."""
        if x in self.projections:
            return self.projections[x]
        result = [[] for _ in self.poses]
        sizes = self.lengths
        for k in range(len(sizes)+1):
            if sum(sizes[:k]) > x or sum(sizes[k:]) > 5-x:
                continue
            # Keep the first k to the left, the rest to the right. A car
            # may have to cross x in advance even when x starts vacant.
            left = [x-sum(sizes[j:k]) for j in range(k)]
            right = [x+1+sum(sizes[k:j]) for j in range(k, len(sizes))]
            for i, p in enumerate(self.poses):
                q = list(p)
                swept = 0
                for j, limit in enumerate(left):
                    if p[j] > limit:
                        q[j] = limit
                        swept |= (1 << p[j]) - (1 << limit)
                for j, limit in enumerate(right, k):
                    if p[j] < limit:
                        q[j] = limit
                        swept |= ((1 << limit) - (1 << p[j])) << sizes[j]
                t = self.poses.index(tuple(q))
                distance = (self.codes[i] ^ self.codes[t]).bit_count()
                result[i].append((swept, t, distance))
        self.projections[x] = result
        return result

    def crossing(self, index, x):
        """Compile a passive response once per lane pattern and board cell."""
        key = index, x
        if key in self.tables:
            return self.tables[key]
        offset = (index % 6) * 6
        h = self.potential(index)
        table = []
        for i, choices in enumerate(self.project(x)):
            entries = []
            for swept, t, distance in choices:
                change = h[t] - h[i]
                motion = (self.codes[t] ^ self.codes[i]) << offset
                entries.append((swept << offset, (t-i) << (3*index),
                                distance+change, motion, change))
            table.append(entries)
        self.tables[key] = table
        return table


def lane(lengths):
    if lengths not in LANES:
        LANES[lengths] = Lane(lengths)
    return LANES[lengths]


def solve(board):
    # Try to attain an absolute lower bound before building any tables.
    # A blocking short car can clear row 2 in one slide. A truck must
    # move down until it starts at row 3. Test the entire swept path.
    target_col = board.index(b'AA') - 12
    lower = 4 - target_col
    for col in range(target_col + 2, 6):
        blocker = board[12 + col]
        if blocker == 46:
            continue
        column = board[col::6]
        size = column.count(blocker)
        if size == 1:
            return -1  # A horizontal vehicle to the right cannot be passed.
        if size == 2:
            if column[0 if column[1] == blocker else 4] != 46:
                break
            lower += 1
        else:
            distance = 3 - column.index(blocker)
            if column[-distance:] != b'.' * distance:
                break
            lower += distance
    else:
        return lower

    # Once a blocker needs help, keep every vehicle, including those
    # behind A. The shortest route may require A to reverse.
    lines = [[] for _ in range(12)]
    for letter in set(board) - {46}:
        first = board.index(letter)
        r, c = divmod(first, 6)
        n = board.count(letter)
        if board.rindex(letter) - first < 3:
            if r == 2 and c > target_col:
                return -1
            lines[r].append((c, n))
        else:
            lines[6+c].append((r, n))

    layout = []
    start = 0
    poses = []
    free = []
    for i, cars in enumerate(lines):
        cars.sort()
        data = lane(tuple(n for _,n in cars))
        p = data.poses.index(tuple(x for x,_ in cars))
        start |= p << (3*i)
        layout.append(data)
        poses.append(p)
        free.append(63 ^ data.masks[p])

    # Grow a superset of each lane's reachable poses. Independently
    # possible vacancies need not coexist, so rejection here is safe.
    reach = [{p} for p in poses]
    changed = True
    while changed:
        changed = False
        for i, data in enumerate(layout):
            seen = reach[i]
            if len(seen) == len(data.poses):
                continue
            base, bit = (6, 1<<i) if i < 6 else (0, 1<<(i-6))
            for k in tuple(seen):
                for j, x, _ in data.edges[k]:
                    if j not in seen and free[base+x] & bit:
                        seen.add(j)
                        free[i] |= 63 ^ data.masks[j]
                        changed = True
    target = layout[2].poses
    if not any(target[j][-1] == 4 for j in reach[2]):
        return -1

    # A must advance to 4. On its final slide columns 3,4,5 are all
    # free of vertical cars. Distances to these independent conditions
    # form a consistent potential, so all reweighted edges cost >= 0.
    penalty = [data.potential(i) for i, data in enumerate(layout)]
    cost = sum(penalty[i][p] for i,p in enumerate(poses))

    # Search the axis with fewer combinations. In bit-board coordinates
    # its lanes are columns. The other (passive) lanes are rows.
    h = v = 1
    for i in range(6):
        h *= len(reach[i])
        v *= len(reach[i+6])
    active = 0 if h < v else 6
    passive = 6 - active
    cut = code = occupied = 0
    drivers = []
    for col in range(6):
        p = passive+col
        code |= layout[p].codes[poses[p]] << (6*col)
        if layout[p].lengths == (2,):
            cut |= 4 << (6*col)
        i = active+col
        occupied |= SPREAD[layout[i].masks[poses[i]]] << col
        if len(reach[i]) == 1:
            continue
        shift = 3*i
        table = [[] for _ in layout[i].poses]
        for k in reach[i]:
            for j, row, flip in layout[i].edges[k]:
                if j not in reach[i]:
                    continue
                p = passive+row
                weight = 1+penalty[i][j]-penalty[i][k]
                table[k].append(((j-k) << shift, SPREAD[flip] << col, weight,
                                 3*p, layout[p].crossing(p, col)))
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
