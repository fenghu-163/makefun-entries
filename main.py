"""Exact costs for a batch of weighted sliding puzzles."""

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
    return neighbors, steps, target


grids = {k: geometry(k) for k in (3, 4)}


def solve(k, tiles, cost):
    neighbors, steps, goal = grids[k]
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

    best = {start: 0}
    queue = [(h, h, start, blank, -1)]
    while queue:
        f, h, board, z, prev = heappop(queue)
        if board == goal:
            return f
        g = f - h
        if best[board] != g:
            continue
        for j in neighbors[z]:
            if j == prev:
                continue
            t = (board >> (4 * j)) & 15
            nxt = board ^ (t << (4 * j)) ^ (t << (4 * z))
            price = g + cost[t]
            if nxt in best and best[nxt] <= price:
                continue
            best[nxt] = price
            estimate = h + (steps[z][t] - steps[j][t]) * cost[t]
            heappush(queue, (price + estimate, estimate, nxt, j, z))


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
    main()
