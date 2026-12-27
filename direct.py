"""Exact cover of row and column digits by feasible cage assignments."""
from itertools import compress
import os


def choose(domains, taken, complete, answer):
    forced = taken
    for _, _, must, _ in domains:
        if must & forced:
            return False
        forced |= must
    singles = 0
    while domains:
        pending = []
        covered = taken
        shared = 0
        for pos, options, must, can in domains:
            exclude = forced ^ must
            require = singles & can
            if can & exclude or require:
                test = exclude | require
                options = [v for v in options if v & test == require]
                if not options:
                    return False
                must = can = options[0]
                for v in options:
                    must &= v
                    can |= v
            if must == can:
                taken |= must
                answer[pos] = must
            else:
                pending.append((pos, options, must, can))
            forced |= must
            shared |= covered & can
            covered |= can
        if covered != complete:
            return False
        domains = pending
        # A claim supported by a single cage belongs to that cage.
        unique = covered ^ shared
        if unique == forced:
            break
        singles = unique & ~forced
    if not domains:
        return True
    pivot = min(domains, key=lambda d: len(d[1]))
    domains.remove(pivot)
    pos, choices, _, _ = pivot
    for v in choices:
        if choose(domains, taken | v, complete, answer):
            answer[pos] = v
            return True
    return False


def solve(data):
    with open(os.path.join(os.path.dirname(__file__), 'domains.txt'), 'rb') as f:
        fields = iter(f.read().split())
        table = dict(zip(fields, fields))
    cells = [(1 << (8*r)) | (1 << (64+8*c)) for r in range(8) for c in range(8)]
    claims = [(0,)*49 + tuple(x << i for i in range(8)) for x in cells]
    # For each occupied digit set map digit characters to a live/dead flag.
    flags = [b'']
    for _ in range(8):
        flags = [s + b'\x01' for s in flags] + [s + b'\x00' for s in flags]
    allowed = [bytes(49) + s + bytes(199) for s in flags]
    small = {}
    lines = iter(data.splitlines())
    result = []
    for _ in range(int(next(lines))):
        h = next(lines)
        n = h[0]-48
        size = h[:1]
        board = bytearray(64)
        full = ((1 << n)-1) * (((1 << (8*n))-1)//255)
        taken = 0
        cages = []
        for _ in range(int(h[2:])):
            line = next(lines)
            if line[0] == 61:
                p = line[6]*8 + line[8]-432
                board[p] = line[2]
                taken |= claims[p][line[2]]
                continue
            i = line.index(32, 2)
            positions = tuple(line[j]*8 + line[j+2]-432 for j in range(i+3, len(line), 4))
            raw = table[size + line[i+1:i+2] + line[:1] + line[2:i]]
            cages.append((len(raw), positions, raw))
        cages.sort()
        occupied = taken
        domains = []
        lookup = []
        for length, positions, raw in cages:
            m = len(positions)
            if m <= 3:
                key = m, raw
                choices = small.get(key)
                if choices is None:
                    small[key] = choices = tuple(zip(*(raw[i::m] for i in range(m))))
            else:
                columns = [raw[i::m] for i in range(m)]
                choices = zip(*columns)
                if length > 280:
                    # Intersect all positions' live bytes in parallel.
                    live = -1
                    for p, col in zip(positions, columns):
                        used = (occupied >> (p & 56)) | (occupied >> (64 + (p & 7)*8))
                        live &= int.from_bytes(col.translate(allowed[used & 255]))
                    choices = compress(choices, live.to_bytes(length//m))
            # A repeated digit on one line loses a claim. Equal claims are
            # interchangeable outside the cage, so retain one witness per mask.
            if m == 2:
                a, b = claims[positions[0]], claims[positions[1]]
                valid = {v: t for t in choices if not (v := a[t[0]] | b[t[1]]) & occupied
                         and v.bit_count() == 4}
            elif m == 3:
                a, b, c = (claims[p] for p in positions)
                valid = {v: t for t in choices if not (v := a[t[0]] | b[t[1]] | c[t[2]]) & occupied
                         and v.bit_count() == 6}
            elif m == 4:
                a, b, c, d = (claims[p] for p in positions)
                valid = {v: t for t in choices if not (v := a[t[0]] | b[t[1]] | c[t[2]] | d[t[3]]) & occupied
                         and v.bit_count() == 8}
            else:
                a, b, c, d, e = (claims[p] for p in positions)
                valid = {v: t for t in choices if not (v := a[t[0]] | b[t[1]] | c[t[2]] | d[t[3]] | e[t[4]]) & occupied
                         and v.bit_count() == 10}
            if len(valid) == 1:
                mask, values = valid.popitem()
                taken |= mask
                occupied |= mask
                for p, digit in zip(positions, values):
                    board[p] = digit
            else:
                options = list(valid)
                must = can = options[0]
                for v in options:
                    must &= v
                    can |= v
                occupied |= must
                domains.append((len(lookup), options, must, can))
                lookup.append((positions, valid))
        answer = [0]*len(lookup)
        if not choose(domains, taken, full | (full << 64), answer):
            raise ValueError("no solution")
        for (positions, valid), mask in zip(lookup, answer):
            for p, digit in zip(positions, valid[mask]):
                board[p] = digit
        result.append(b''.join(board[i:i+n] for i in range(0, 8*n, 8)))
    return b'\n'.join(result) + b'\n'


if __name__ == '__main__':
    source = os.getenv('MAKEFUN_INPUT_DIR', '/input')
    target = os.getenv('MAKEFUN_OUTPUT_DIR', '/output')
    name, = os.listdir(source)
    with open(os.path.join(source, name), 'rb') as stream:
        output = solve(stream.read())
    with open(os.path.join(target, name[:-3] + '.out'), 'wb') as stream:
        stream.write(output)
