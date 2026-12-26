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
    target = sum((i + 1) << (4 * i) for i in range(k * k - 1))
    directions = []
    # Edges are indexed so every node can refer to the legal continuations
    # of its last edge, excluding an immediate reversal.
    for z in cells:
        for j in neighbors[z]:
            directions.append((z, j))
    edges = []
    for z, j in directions:
        masks = [t << (4 * z) | t << (4 * j) for t in cells]
        rising = [steps[z][t] > steps[j][t] for t in cells]
        edges.append((4 * j, masks, rising))
    onward = [[directions.index((j, d)) for d in neighbors[j] if d != z]
              for z, j in directions]
    first = [[directions.index((z, j)) for j in neighbors[z]] for z in cells]
    return steps, target, edges, onward, first


grids = {k: geometry(k) for k in (3, 4)}


def solve(k, tiles, cost):
    steps, goal, edges, onward, first = grids[k]
    blank = tiles.index(0)
    seen = parity = start = h = 0
    for i, t in enumerate(tiles):
        if t:
            parity ^= (seen >> t).bit_count()
            seen |= 1 << t
            start |= t << (4 * i)
            h += steps[i][t] * cost[t]
    if (parity ^ (blank // k + 1 if k == 4 else 0)) & 1:
        return -1

    if not h:
        return 0

    # A slide toward home preserves g+Manhattan. A slide away increases
    # it by twice the tile's cost. Thus search only needs to price detours.
    moves = [(shift, [(mask, w if up else 0)
                      for mask, up, w in zip(masks, rising, cost)], onward[i])
             for i, (shift, masks, rising) in enumerate(edges)]
    closed = set()
    waiting = {}
    prices = []
    active = [(start, first[blank])]
    penalty = 0
    while True:
        while active:
            board, options = active.pop()
            if board in closed:
                continue
            closed.add(board)
            for edge in options:
                shift, swaps, following = moves[edge]
                mask, extra = swaps[board >> shift & 15]
                nxt = board ^ mask
                if not extra:
                    if nxt == goal:
                        return h + 2 * penalty
                    active.append((nxt, following))
                else:
                    key = penalty + extra
                    bucket = waiting.get(key)
                    if bucket is None:
                        heappush(prices, key)
                        waiting[key] = [(nxt, following)]
                    else:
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
