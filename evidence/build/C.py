"""Solve arithmetic grids with exact-cover propagation on whole cages."""
import os


def search(domains, taken, all_bits, solution):
    # Each bit is a (row, digit) or (column, digit) claim. Every bit in
    # all_bits must be covered exactly once across the selected tuples.
    singles = 0
    forced = taken
    for _, _, must, _ in domains:
        if forced & must:
            return False
        forced |= must
    while domains:
        new = []
        changed = False
        covered = taken
        shared = 0
        shortest = 100000
        for index, masks, required, possible in domains:
            # Own compulsory claims are exempt. A bit with one surviving
            # supporting cage must be present in that cage's final choice.
            banned = forced ^ required
            needed = required | (singles & possible)
            if possible & banned or needed != required:
                if needed & banned:
                    return False
                if needed == required:
                    masks = [x for x in masks if not x & banned]
                else:
                    test = banned | needed
                    masks = [x for x in masks if x & test == needed]
                if not masks:
                    return False
                possible = required = masks[0]
                for x in masks:
                    possible |= x
                    required &= x
                changed = True
            if required == possible:
                taken |= required
                solution[index] = required
                changed = True
            else:
                if len(masks) < shortest:
                    shortest = len(masks)
                    pivot = len(new)
                new.append((index, masks, required, possible))
            forced |= required
            shared |= covered & possible
            covered |= possible
        if covered != all_bits:
            return False
        unique = covered ^ shared
        if not changed and unique & forced == unique:
            break
        singles = unique
        domains = new
    if not domains:
        return True
    index, choices, _, _ = new.pop(pivot)
    for mask in choices:
        if search(new, taken | mask, all_bits, solution):
            solution[index] = mask
            return True
    return False


def solve(data):
    with open(os.path.join(os.path.dirname(__file__), 'domains.txt'), 'rb') as stream:
        pairs = iter(stream.read().split())
        table = dict(zip(pairs, pairs))
    weights = [(1 << (8*r)) | (1 << (64+8*c)) for r in range(8) for c in range(8)]
    claims = [(0,) * 49 + tuple(w << j for j in range(8)) for w in weights]
    # For a long list of arithmetic choices, simultaneously mark each
    # tuple with a clash in any position by setting its byte to 0xff.
    patterns = [b'']
    for _ in range(8):
        patterns = [x + b'\0' for x in patterns] + [x + b'\xff' for x in patterns]
    block = [bytes(49) + x + bytes(199) for x in patterns]
    pairs_cache = {}
    lines = iter(data.splitlines())
    results = []
    for _ in range(int(next(lines))):
        header = next(lines)
        n = header[0] - 48
        key = header[:1]
        # Fixed stride 8 gives one byte per line in each 64-bit half.
        board = bytearray(64)
        complete = ((1 << n) - 1) * (((1 << (8*n))-1)//255)
        complete |= complete << 64
        used = 0
        cages = []
        for _ in range(int(header[2:])):
            line = next(lines)
            if line[0] == 61:  # '='. Coordinates are single ASCII digits.
                cell = line[6]*8 + line[8] - 432
                board[cell] = line[2]
                used |= weights[cell] << (line[2]-49)
                continue
            i = line.index(32, 2)
            # 432 is 8*ord('0') + ord('0'). Split off the common pair case.
            if line[i+1] == 50:
                cells = [line[i+3]*8 + line[i+5] - 432, line[i+7]*8 + line[i+9] - 432]
            else:
                cells = [line[j]*8 + line[j+2] - 432 for j in range(i+3, len(line), 4)]
            raw = table[key + line[i+1:i+2] + line[:1] + line[2:i]]
            cages.append((len(raw), cells, raw))
        cages.sort()
        # Small domains often reserve bits even before fixing a full tuple.
        occupied = used
        domains = []
        lookup = []
        for _, cells, raw in cages:
            m = len(cells)
            bulk = m >= 4 and len(raw) > 280
            if m == 2:
                a, b = claims[cells[0]], claims[cells[1]]
                cached = pairs_cache.get(raw)
                if cached is None:
                    columns = raw[::2], raw[1::2]
                    pairs_cache[raw] = cached = columns, tuple(zip(*columns))
                columns, choices = cached
                masks = [a[x] | b[y] for x, y in choices]
            elif m == 3:
                a, b, c = claims[cells[0]], claims[cells[1]], claims[cells[2]]
                columns = raw[::3], raw[1::3], raw[2::3]
                masks = [a[x] | b[y] | c[z] for x, y, z in zip(*columns)]
            else:
                columns = [raw[j::m] for j in range(m)]
                if bulk:
                    reject = 0
                    for col, cell in zip(columns, cells):
                        conflict = (occupied >> (cell & 56)) | (occupied >> (64 + (cell & 7)*8))
                        reject |= int.from_bytes(col.translate(block[conflict & 255]))
                    if reject:
                        # Repeat the byte marks once per position. Removing
                        # 0xff bytes keeps each column in the same order.
                        width = len(columns[0])
                        marked = int.from_bytes(reject.to_bytes(width)*m)
                        marked |= int.from_bytes(b''.join(columns))
                        raw = marked.to_bytes(len(raw)).translate(None, b'\xff')
                        stride = len(raw)//m
                        columns = [raw[i:i+stride] for i in range(0, len(raw), stride)]
                if m == 4:
                    a, b, c, d = [claims[cell] for cell in cells]
                    masks = [a[x] | b[y] | c[z] | d[w] for x, y, z, w in zip(*columns)]
                else:
                    a, b, c, d, e = [claims[cell] for cell in cells]
                    masks = [a[x] | b[y] | c[z] | d[w] | e[v] for x, y, z, w, v in zip(*columns)]
            # A repeated digit on the same line loses at least one claim.
            width = 2*m
            if bulk:
                valid = [x for x in masks if x.bit_count() == width]
            else:
                valid = [x for x in masks if not occupied & x and x.bit_count() == width]
            if len(valid) == 1:
                used |= valid[0]
                occupied |= valid[0]
                pos = masks.index(valid[0])
                for cell, col in zip(cells, columns):
                    board[cell] = col[pos]
                continue
            must = can = valid[0]
            for x in valid:
                must &= x
                can |= x
            occupied |= must
            domains.append((len(lookup), valid, must, can))
            lookup.append((cells, masks, columns))
        solution = [0] * len(domains)
        if not search(domains, used, complete, solution):
            raise ValueError("no solution")
        # Equal masks are interchangeable because the rest of the puzzle
        # sees only line occupancy. Recover any matching local witness.
        for (cells, masks, columns), selected in zip(lookup, solution):
            pos = masks.index(selected)
            for cell, col in zip(cells, columns):
                board[cell] = col[pos]
        results.append(b''.join(board[j:j+n] for j in range(0, 8*n, 8)))
    return b'\n'.join(results) + b'\n'


if __name__ == '__main__':
    source = os.getenv('MAKEFUN_INPUT_DIR', '/input')
    target = os.getenv('MAKEFUN_OUTPUT_DIR', '/output')
    name, = os.listdir(source)
    with open(os.path.join(source, name), 'rb') as stream:
        output = solve(stream.read())
    with open(os.path.join(target, name[:-3] + '.out'), 'wb') as stream:
        stream.write(output)
