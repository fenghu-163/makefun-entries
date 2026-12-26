"""Cage domains with exact-cover propagation, followed by exhaustive branching."""
import os
from itertools import compress

# The low 36 bits reserve (row, digit). The high 36 reserve (column, digit).
B = [[((1 << (6*(i//6))) | (1 << (36+6*(i%6)))) << d for d in range(6)]
     for i in range(36)]
B = [[0]*49 + b for b in B]
def load_rules():
    """Read the 15 board-size/arity blocks without splitting unused domains."""
    by_order = {}
    filename = os.path.join(os.path.dirname(__file__), 'tuples.txt')
    with open(filename, 'rb') as stream:
        # One line per block enables direct streaming without a full-size copy.
        for order in range(4, 7):
            index = [None, None]
            for arity in range(2, 7):
                keys, data = stream.readline().rstrip(b'\r\n').split(b':', 1)
                domains = dict(zip(keys.split(b'\t'), data.split(b'\t'), strict=True))
                index.append(domains)
            by_order[order] = index
    return by_order


tables = load_rules()
full = {}
positions = {}
for n in (4,5,6):
    units = sum(((1 << n)-1) << (6*i) for i in range(n))
    full[n] = units | (units << 36)
    positions[n] = [2*(i//6*n+i%6) for i in range(36)]
links = [{j for j in range(36) if i != j and (i//6 == j//6 or i%6 == j%6)}
         for i in range(36)]
shifts = [(6*(i//6), 36+6*(i%6)) for i in range(36)]
filters = [bytes(49) + bytes(int(not (m >> d) & 1) for d in range(6)) + bytes(201) for m in range(64)]


def path(cells):
    # Every connected cage of size >= 3 has a cell with two neighbours.
    a,b,c,*tail = cells
    if b in links[a] and b in links[c]:
        return cells
    if a in links[b] and a in links[c]:
        return [b,a,c]+tail
    if c in links[a] and c in links[b]:
        return [b,c,a]+tail
    for b in cells:
        near = [i for i in cells if i in links[b]]
        if len(near) >= 2:
            a,c = near[:2]
            return [a,b,c] + [i for i in cells if i != a and i != b and i != c]


def candidates(cells, vals, occupied):
    k = len(cells)
    a,b = B[cells[0]],B[cells[1]]
    if k == 2:
        return [(m,v) for v in vals if not (m := a[v[0]] | b[v[1]]) & occupied]
    c = B[cells[2]]
    if k == 3:
        return [(m,v) for v in vals if not (m := a[v[0]] | b[v[1]] | c[v[2]]) & occupied and m.bit_count() == 6]
    d = B[cells[3]]
    if type(vals) is tuple:
        # One byte per candidate. Translate a column of the tuple table
        # to 0/1 support flags and intersect all restricted columns at once.
        width = k+1
        flags = -1
        raw, vals = vals
        for j,i in enumerate(cells):
            x,y = shifts[i]
            forbidden = (occupied >> x | occupied >> y) & 63
            if forbidden:
                flags &= int.from_bytes(raw[j::width].translate(filters[forbidden]),'little')
        if flags != -1:
            vals = compress(vals, flags.to_bytes(len(vals),'little'))
        # All conflicts with previous cages have already been removed.
        occupied = 0
    # Two distinct bits per cell iff no digit repeats along a line.
    if k == 4:
        return [(m,v) for v in vals if not (m := a[v[0]] | b[v[1]] | c[v[2]] | d[v[3]]) & occupied and m.bit_count() == 8]
    e = B[cells[4]]
    if k == 5:
        return [(m,v) for v in vals if not (m := a[v[0]] | b[v[1]] | c[v[2]] | d[v[3]] | e[v[4]]) & occupied and m.bit_count() == 10]
    f = B[cells[5]]
    return [(m,v) for v in vals if not (m := a[v[0]] | b[v[1]] | c[v[2]] | d[v[3]] | e[v[4]] | f[v[5]]) & occupied and m.bit_count() == 12]


def search(todo, fixed, chosen, complete, reserved):
    # reserved includes all fixed digits AND each remaining cage's mandatory
    # claims. These sets are kept disjoint. unique means one supporting cage.
    unique = 0
    while todo:
        pending = []
        seen = fixed
        twice = 0
        best = 100000
        for record in todo:
            cells, opts, req, union = record
            need = unique & union
            forbidden = reserved ^ req
            if union & forbidden or need & ~req:
                if need & forbidden:
                    return
                if need:
                    check = forbidden | need
                    opts = [pair for pair in opts if pair[0] & check == need]
                else:
                    opts = [pair for pair in opts if not pair[0] & forbidden]
                if not opts:
                    return
                if len(opts) == 1:
                    m,v = opts[0]
                    fixed |= m
                    reserved |= m
                    # Earlier undecided cages can still list a newly fixed bit.
                    twice |= seen & m
                    seen |= m
                    chosen.append((cells,v))
                    continue
                common = union = opts[0][0]
                for m, v in opts:
                    common &= m
                    union |= m
                reserved |= common
                record = cells, opts, common, union
            twice |= seen & union
            seen |= union
            if len(opts) < best:
                take = len(pending)
                best = len(opts)
            pending.append(record)
        if seen != complete:
            return
        if not pending:
            break
        todo = pending
        unique = seen ^ twice
        # At equality there are neither outstanding conflicts with a
        # reservation nor newly forced claims. Branch on a smallest domain.
        if reserved == unique:
            tail = todo.copy()
            cells, opts, req, union = tail.pop(take)
            for m,v in opts:
                result = search(tail, fixed | m, chosen + [(cells,v)], complete, reserved | m)
                if result:
                    return result
            return
    return chosen


def batch(data):
    lines = iter(data.splitlines())
    result = bytearray()
    for _ in range(int(next(lines))):
        size = next(lines)
        n = size[0]-48
        by_size = tables[n]
        count = n*n
        groups = [[] for _ in range(7)]
        out = positions[n]
        grid = bytearray(b'  '*count)
        grid[2*n-1::2*n] = b'\n'*n
        fixed = 0
        while count:
            s = next(lines)
            # Single-digit coordinates in the specified single-space layout.
            # ASCII row * 6 + column minus 7 * ord('0') indexes a 6-wide grid.
            if len(s) == 5:
                i = 6*s[2]+s[4]-336
                grid[out[i]] = s[0]
                fixed |= B[i][s[0]]
                count -= 1
            else:
                if len(s) <= 12:  # binary cages have at most a 2-digit target
                    cells = (s[-7]*6+s[-5]-336, s[-3]*6+s[-1]-336)
                    k = 2
                    key = s[:-8]
                else:
                    j = s.index(b' ')+3
                    cells = path([s[i]*6+s[i+2]-336 for i in range(j,len(s),4)])
                    k = len(cells)
                    key = s[:j-1]
                count -= k
                rule = by_size[k]
                vals = rule[key]
                if type(vals) is bytes:
                    # Retain the unsplit text for bulk filtering only when
                    # the domain is large enough to justify the setup cost.
                    choices = vals.split()
                    rule[key] = vals = (vals, choices) if k >= 4 and len(choices) >= 40 else choices
                groups[k].append((cells, vals))
        todo = []
        reserved = fixed
        for group in groups[2:]:
            for cells, vals in group:
                opts = candidates(cells, vals, reserved)
                if len(opts) == 1:
                    m,v = opts[0]
                    for i,d in zip(cells,v):
                        grid[out[i]] = d
                    fixed |= m
                    reserved |= m
                else:
                    common = cover = opts[0][0]
                    for m,v in opts:
                        common &= m
                        cover |= m
                    reserved |= common
                    todo.append((cells, opts, common, cover))
        for cells,v in search(todo, fixed, [], full[n], reserved):
            for i,d in zip(cells,v):
                grid[out[i]] = d
        result.extend(grid)
    return result


if __name__ == '__main__':
    src = os.getenv("MAKEFUN_INPUT_DIR", "/input")
    dst = os.getenv("MAKEFUN_OUTPUT_DIR", "/output")
    name, = os.listdir(src)
    with open(os.path.join(src, name), 'rb') as f:
        answers = batch(f.read())
    with open(os.path.join(dst, name[:-3]+'.out'), 'wb') as f:
        f.write(answers)
