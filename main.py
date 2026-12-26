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
            if len(masks) == 1:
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
        if not changed and unique == singles:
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
    digits = bytes.maketrans(b'12345678', bytes([1, 2, 4, 8, 16, 32, 64, 128]))
    lines = iter(data.splitlines())
    results = []
    for _ in range(int(next(lines))):
        header = next(lines)
        n = header[0] - 48
        key = header[:1]
        board = bytearray(64)
        complete = ((1 << n) - 1) * (((1 << (8*n))-1)//255)
        complete |= complete << 64
        used = 0
        cages = []
        for _ in range(int(header[2:])):
            line = next(lines)
            if line[0] == 61:
                cell = line[6]*8 + line[8] - 432
                board[cell] = line[2]
                used |= weights[cell] << (line[2]-49)
                continue
            i = line.index(32, 2)
            cells = [line[j]*8 + line[j+2] - 432 for j in range(i+3, len(line), 4)]
            raw = table[key + line[i+1:i+2] + line[:1] + line[2:i]]
            cages.append((len(raw), cells, raw))
        cages.sort()
        domains = []
        lookup = []
        for _, cells, raw in cages:
            m = len(cells)
            cols = raw.translate(digits)
            a, b, *rest = (weights[cell] for cell in cells)
            if m == 2:
                masks = [a*x | b*y for x, y in zip(cols[::2], cols[1::2])]
            elif m == 3:
                c, = rest
                masks = [a*x | b*y | c*z for x, y, z in zip(cols[::3], cols[1::3], cols[2::3])]
            elif m == 4:
                c, d = rest
                masks = [a*x | b*y | c*z | d*w for x, y, z, w in
                         zip(cols[::4], cols[1::4], cols[2::4], cols[3::4])]
            else:
                c, d, e = rest
                masks = [a*x | b*y | c*z | d*w | e*v for x, y, z, w, v in
                         zip(cols[::5], cols[1::5], cols[2::5], cols[3::5], cols[4::5])]
            valid = [x for x in masks if not used & x and x.bit_count() == 2*m]
            if len(valid) == 1:
                used |= valid[0]
                pos = masks.index(valid[0]) * m
                for cell, value in zip(cells, raw[pos:pos+m]):
                    board[cell] = value
                continue
            must = can = valid[0]
            for x in valid:
                must &= x
                can |= x
            domains.append((len(lookup), valid, must, can))
            lookup.append((cells, masks, raw))
        solution = [0] * len(domains)
        if not search(domains, used, complete, solution):
            raise ValueError("no solution")
        for (cells, masks, raw), selected in zip(lookup, solution):
            m = len(cells)
            pos = masks.index(selected)*m
            for cell, value in zip(cells, raw[pos:pos+m]):
                board[cell] = value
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
