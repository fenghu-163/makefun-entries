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
            swaps, following = [], []
            for t in cells:
                mask = piece[j][t] ^ piece[z][t]
                price = t if steps[z][t] > steps[j][t] else 0
                swaps.append((price, (mask, following)))
            # Only sliding into the final blank position can finish the puzzle.
            finish = target ^ swaps[z + 1][1][0] if j == k * k - 1 else 0
            edges[z, j] = (20 + 4 * j, swaps, finish, following)
    for (z, j), (_, _, _, following) in edges.items():
        following.extend(edges[j, d][:3] for d in neighbors[j] if d != z)
    first = [[edges[z, j][:3] for j in neighbors[z]] for z in cells]
    return steps, target, first, piece


grids = {k: geometry(k) for k in (3, 4)}


def solve(k, tiles, cost):
    steps, _, first, piece = grids[k]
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
    active = [(start, (0, first[blank]))]
    penalty = 0
    while True:
        # Within this entire priority level a tile always incurs the
        # same extra cost, so find its destination bucket just once.
        by_tile = [None] * 16
        while active:
            parent, (mask, options) = active.pop()
            board = parent ^ mask
            if board in closed:
                continue
            closed.add(board)
            for shift, swaps, finish in options:
                t, action = swaps[board >> shift & 15]
                if not t:
                    if board == finish:
                        return h + 2 * penalty
                    active.append((board, action))
                else:
                    bucket = by_tile[t]
                    if bucket is None:
                        key = penalty + cost[t]
                        bucket = waiting.get(key)
                        if bucket is None:
                            heappush(prices, key)
                            waiting[key] = bucket = []
                        by_tile[t] = bucket
                    bucket.append((board, action))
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
