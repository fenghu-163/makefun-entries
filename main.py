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
                swaps.append((mask, t if steps[z][t] > steps[j][t] else 0))
            edges[z, j] = (20 + 4 * j, swaps, [])
    for (z, j), (_, _, following) in edges.items():
        following.extend(edges[j, d] for d in neighbors[j] if d != z)
    first = [[edges[z, j] for j in neighbors[z]] for z in cells]
    return steps, target, first, piece


grids = {k: geometry(k) for k in (3, 4)}


def solve(k, tiles, cost):
    steps, goal, first, piece = grids[k]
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

    # A slide toward home preserves g+Manhattan. A slide away increases
    # it by twice the tile's cost. Thus search only needs to price detours.
    closed = set()
    waiting = {}
    prices = []
    active = [(start, first[blank])]
    penalty = 0
    while True:
        # Within this entire priority level a tile always incurs the
        # same extra cost, so find its destination bucket just once.
        by_tile = [None] * 16
        while active:
            board, options = active.pop()
            if board in closed:
                continue
            closed.add(board)
            for shift, swaps, following in options:
                mask, t = swaps[board >> shift & 15]
                nxt = board ^ mask
                if not t:
                    if nxt == goal:
                        return h + 2 * penalty
                    active.append((nxt, following))
                else:
                    bucket = by_tile[t]
                    if bucket is None:
                        key = penalty + cost[t]
                        bucket = waiting.get(key)
                        if bucket is None:
                            heappush(prices, key)
                            waiting[key] = bucket = []
                        by_tile[t] = bucket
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
