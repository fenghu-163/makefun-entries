"""Exact costs for a batch of weighted sliding puzzles."""

import gc
import os
from heapq import heappop, heappush


def geometry(k):
    cells = range(k * k)
    neighbors = []
    steps = []
    for i in cells:
        r, c = divmod(i, k)
        d = [abs(r - j // k) + abs(c - j % k) for j in cells]
        neighbors.append([j for j in cells if d[j] == 1])
        steps.append([0] + d[:-1])
    # Keep the entire permutation above a reversible XOR of position tags.
    piece = []
    for i in cells:
        row = [0]
        for t in range(1, k * k):
            u = 16 * i + t
            tag = ((u * u * 2654435769) & 0xffffffff) >> 12
            row.append((t << (20 + 4 * i)) | tag)
        piece.append(row)
    # Each line has a 4 x 4 bit matrix (position, home position). Only
    # tiles already in their home line occupy a bit. A slide updates
    # both matrices and the permutation with the same XOR.
    lines = [list(range(r, r + k)) for r in range(0, k*k, k)]
    lines += [list(range(c, k*k, k)) for c in range(k)]
    line_masks = []
    crossings = {}
    for n, line in enumerate(lines):
        base = 84 + 16*n
        full = 65535 << base
        line_masks.append(full)
        for x, i in enumerate(line):
            for y, home in enumerate(line):
                if home == k*k - 1:
                    continue
                piece[i][home+1] |= 1 << (base + 4*x + y)
                crossed = sum(1 << (base + 4*a + b) for a in range(k)
                              for b in range(k) if (a-x)*(b-y) < 0)
                crossings[n < k, i, home+1] = crossed, full
    target = 0
    for i in range(k * k - 1):
        target ^= piece[i][i + 1]
    # Link directed edges once per width. A continuation carries its own
    # allowed next steps, excluding the strictly wasteful immediate undo.
    edges = {}
    for z in cells:
        for j in neighbors[z]:
            swaps = []
            for t in cells:
                mask = piece[j][t] ^ piece[z][t]
                away = steps[z][t] > steps[j][t]
                vertical = abs(z-j) == k
                check, line = crossings.get((vertical, j if away else z, t), (0, 0))
                swaps.append((mask, t if away else 0, check, line))
            edges[z, j] = (20 + 4 * j, swaps, [])
    for (z, j), (_, _, following) in edges.items():
        following.extend(edges[j, d] for d in neighbors[j] if d != z)
    first = [[edges[z, j] for j in neighbors[z]] for z in cells]
    return steps, target, first, piece, lines, line_masks


grids = {k: geometry(k) for k in (3, 4)}


def cover(bits, lines, cost, cache):
    # Remove the minimum weight needed to leave the line in home order.
    if bits in cache:
        return cache[bits]
    remaining = bits
    best = [0] * 5
    total = 0
    while remaining:
        p = remaining.bit_length() - 1
        remaining ^= 1 << p
        rank = p & 3
        w = cost[lines[(p-84)//16][rank]+1]
        total += w
        best[rank] = w + max(best[rank+1:])
    cache[bits] = total - max(best)
    return cache[bits]


def solve(k, tiles, cost):
    steps, goal, first, piece, lines, line_masks = grids[k]
    blank = tiles.index(0)
    seen = parity = start = h = 0
    for i, t in enumerate(tiles):
        if t:
            parity ^= (seen >> t).bit_count()
            seen |= 1 << t
            start ^= piece[i][t]
            h += steps[i][t] * cost[t]
    if (parity ^ (blank // k + 1 if k == 4 else 0)) & 1:
        return -1

    if not h:
        return 0

    # Priority = detours paid + detours still forced by line conflicts.
    # Inserting/removing a tile changes one cover by at most its weight.
    closed = set()
    waiting = {}
    prices = []
    active = [(start, first[blank])]
    cache = {0: 0}
    penalty = sum(cover(start & line, lines, cost, cache) for line in line_masks)
    while True:
        while active:
            board, options = active.pop()
            if board in closed:
                continue
            closed.add(board)
            for shift, swaps, following in options:
                mask, t, check, line = swaps[board >> shift & 15]
                nxt = board ^ mask
                key = penalty + cost[t]
                if check and board & check:
                    key += (cover(nxt & line, lines, cost, cache)
                            - cover(board & line, lines, cost, cache))
                if key == penalty:
                    if nxt == goal:
                        return h + 2 * penalty
                    active.append((nxt, following))
                else:
                    bucket = waiting.get(key)
                    if bucket is None:
                        heappush(prices, key)
                        waiting[key] = bucket = []
                    bucket.append((nxt, following))
        penalty = heappop(prices)
        active = waiting.pop(penalty)


def main():
    root = os.environ.get("MAKEFUN_INPUT_DIR", "/input")
    dest = os.environ.get("MAKEFUN_OUTPUT_DIR", "/output")
    name, = os.listdir(root)
    with open(os.path.join(root, name), "rb") as f:
        data = list(map(int, f.read().split()))
    answers = []
    pos = 1
    for _ in range(data[0]):
        k = data[pos]
        mid = pos + k * k
        board = data[pos + 1:mid + 1]
        weights = [0] + data[mid + 1:mid + k * k]
        answers.append(str(solve(k, board, weights)))
        pos = mid + k * k
    with open(os.path.join(dest, name[:-3] + ".out"), "wb") as f:
        f.write(("\n".join(answers) + "\n").encode())


if __name__ == "__main__":
    gc.disable()
    main()
