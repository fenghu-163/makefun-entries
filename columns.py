"""Solve arithmetic grids by exact cover of (line, digit) pairs."""
import os


def search(domains, taken, complete, solution):
    forced = taken
    for _, _, must, _ in domains:
        if must & forced:
            return False
        forced |= must
    singles = 0
    while domains:
        pending = []
        shared = 0
        covered = taken
        for i, masks, must, can in domains:
            # Remove other cages' compulsory bits and require any line-digit
            # supported only here. The latter cannot occur in another cage.
            banned = forced ^ must
            need = singles & can
            if can & banned or need:
                if need:
                    test = banned | need
                    masks = [v for v in masks if v & test == need]
                else:
                    masks = [v for v in masks if not v & banned]
                if not masks:
                    return False
                must = can = masks[0]
                for v in masks:
                    must &= v
                    can |= v
            if must == can:
                taken |= must
                solution[i] = must
            else:
                pending.append((i, masks, must, can))
            forced |= must
            shared |= covered & can
            covered |= can
        if covered != complete:
            return False
        domains = pending
        unique = covered ^ shared
        if unique == forced:
            break
        singles = unique & ~forced
    if not domains:
        return True
    pivot = min(domains, key=lambda d: len(d[1]))
    domains.remove(pivot)
    i, choices, _, _ = pivot
    for v in choices:
        if search(domains, taken | v, complete, solution):
            solution[i] = v
            return True
    return False


def solve(data):
    with open(os.path.join(os.path.dirname(__file__), 'domains.txt'), 'rb') as f:
        fields = iter(f.read().split(b'\t'))
        table = dict(zip(fields, fields))
    cells = [(1 << (8*r)) | (1 << (64+8*c)) for r in range(8) for c in range(8)]
    claims = [(0,)*49 + tuple(x << i for i in range(8)) for x in cells]
    flags = [b'']
    for _ in range(8):
        flags = [s + b'\0' for s in flags] + [s + b'\xff' for s in flags]
    block = [bytes(49) + s + bytes(199) for s in flags]
    pairs = {}
    lines = iter(data.splitlines())
    results = []
    for _ in range(int(next(lines))):
        header = next(lines)
        size = header[:1]
        n = header[0]-48
        full = ((1 << n)-1) * (((1 << (8*n))-1)//255)
        board = bytearray(64)
        used = 0
        cages = []
        for _ in range(int(header[2:])):
            line = next(lines)
            if line[0] == 61:
                p = line[6]*8 + line[8]-432
                board[p] = line[2]
                used |= claims[p][line[2]]
                continue
            start = line.index(32, 2)+3
            raw = table[size + line[:start-1]]
            if line[start-2] == 50:
                pos = [line[start]*8 + line[start+2]-432, line[start+4]*8 + line[start+6]-432]
            else:
                pos = [line[i]*8 + line[i+2]-432 for i in range(start,len(line),4)]
            cages.append((len(raw), pos, raw))
        cages.sort()
        occupied = used
        domains = []
        lookup = []
        for length, pos, raw in cages:
            m = len(pos)
            if m == 2:
                pair = pairs.get(raw)
                if pair is None:
                    cols = raw.split()
                    pairs[raw] = pair = cols, tuple(zip(*cols))
                cols, digits = pair
                a, b = claims[pos[0]], claims[pos[1]]
                masks = [a[x] | b[y] for x,y in digits]
            else:
                cols = raw.split()
                if length > 280:
                    # Each byte flags an entire tuple. Discard the same offsets
                    # from every position before building its full masks.
                    reject = 0
                    for p, col in zip(pos, cols):
                        used_here = (occupied >> (p & 56)) | (occupied >> (64 + (p & 7)*8))
                        reject |= int.from_bytes(col.translate(block[used_here & 255]))
                    if reject:
                        width = len(cols[0])
                        marked = int.from_bytes((reject.to_bytes(width) + b'\0') * m)
                        marked |= int.from_bytes(raw)
                        cols = marked.to_bytes(length).translate(None, b'\xff').split()
                if m == 3:
                    a, b, c = claims[pos[0]], claims[pos[1]], claims[pos[2]]
                    masks = [a[x] | b[y] | c[z] for x,y,z in zip(*cols)]
                elif m == 4:
                    a, b, c, d = [claims[p] for p in pos]
                    masks = [a[x] | b[y] | c[z] | d[w] for x,y,z,w in zip(*cols)]
                else:
                    a, b, c, d, e = [claims[p] for p in pos]
                    masks = [a[x] | b[y] | c[z] | d[w] | e[t] for x,y,z,w,t in zip(*cols)]
            width = 2*m
            valid = [v for v in masks if not occupied & v and v.bit_count() == width]
            if len(valid) == 1:
                used |= valid[0]
                occupied |= valid[0]
                j = masks.index(valid[0])
                for p, col in zip(pos, cols):
                    board[p] = col[j]
            else:
                must = can = valid[0]
                for v in valid:
                    must &= v
                    can |= v
                occupied |= must
                domains.append((len(lookup), valid, must, can))
                lookup.append((pos, masks, cols))
        solution = [0]*len(lookup)
        if not search(domains, used, full | (full << 64), solution):
            raise ValueError("no solution")
        for (pos, masks, cols), v in zip(lookup, solution):
            j = masks.index(v)
            for p, col in zip(pos, cols):
                board[p] = col[j]
        results.append(b''.join(board[i:i+n] for i in range(0, 8*n, 8)))
    return b'\n'.join(results) + b'\n'


if __name__ == '__main__':
    source = os.getenv('MAKEFUN_INPUT_DIR', '/input')
    target = os.getenv('MAKEFUN_OUTPUT_DIR', '/output')
    name, = os.listdir(source)
    with open(os.path.join(source, name), 'rb') as stream:
        output = solve(stream.read())
    with open(os.path.join(target, name[:-3] + '.out'), 'wb') as stream:
        stream.write(output)
