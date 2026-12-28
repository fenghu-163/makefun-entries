"""Minimum-cost pancake flips by A* with two views of a weighted relaxation."""
import os


def layout(n):
    """Price-independent transitions, shared by all stacks of a given size."""
    width = 1 << (n - 1)
    size = n * width
    bits = (size + 7) & -8
    full = (1 << size) - 1
    moves = []
    rows = [[] for _ in range(width)]
    for k in range(2, n + 1):
        cut = 1 << (k - 1)
        # In the search, reverse k-1 gap bits and replace the cut bit.
        rev = [0]
        for i in range(1, k):
            rev += [x + (cut >> i) for x in rev]
        for x, row in enumerate(rows):
            y = (x & -(2 * cut)) | rev[x % cut]
            row.append((y, y + cut if k < n else y))

        # In the relaxation, bit i represents a whole abstract state.
        # Swapping coordinates a,b of i exchanges two sets of bits b-a apart.
        swaps = []
        for i in range((k - 1) // 2):
            a, b = 1 << i, 1 << (k - 2 - i)
            one = (full // ((1 << a) + 1)) << a
            swaps.append((b - a, one & (full // ((1 << b) + 1))))
        clear = full // ((1 << cut) + 1) if k < n else 0
        suffix = full ^ ((1 << (k * width)) - 1)
        moves.append((cut, clear, swaps, (n - k) * width, suffix))

    # Block j contains the masks with largest pancake at position j.
    flip = [((n - 1 - 2*i) * width, ((1 << width) - 1) << (i * width))
            for i in range(n // 2)]
    # Exchange bit-plane index with the low three bits of the state index.
    planes = []
    for bit, pattern in ((1, 0xaa), (2, 0xcc), (4, 0xf0)):
        low = ((1 << bits) - 1) // 255 * pattern
        mask = sum(low << (i * bits) for i in range(8) if not i & bit)
        planes.append(((bits - 1) * bit, mask))
    adjacent = [[1 << min(i, j) if abs(i-j) == 1 else 0 for j in range(n)]
                for i in range(n)]
    return rows, adjacent, moves, flip, planes, bits


def distances(n, prices, moves, flip, planes, bits):
    """Dijkstra from sorted, all states at one cost in a single integer."""
    all_states = (1 << (n << (n - 1))) - 1
    pending = [0] * (2 * n * max(prices) + 1)
    pending[0] = 1 << ((n - 1) << (n - 1))
    seen = 0
    digits = [0] * 8
    actions = list(zip(prices, moves))
    for cost, layer in enumerate(pending):
        x = layer & ~seen
        if not x:
            continue
        seen |= x
        for i in range(cost.bit_length()):
            if cost & (1 << i):
                digits[i] |= x
        if seen == all_states:
            break

        # One full block reversal supplies every reversed prefix.
        r = x
        for shift, low in flip:
            delta = (x ^ (x >> shift)) & low
            r ^= delta | (delta << shift)
        for price, (cut, clear, swaps, offset, suffix) in actions:
            y = (r >> offset) | (x & suffix)
            for shift, low in swaps:
                delta = (y ^ (y >> shift)) & low
                y ^= delta | (delta << shift)
            # Every subset of touched gaps is possible in this relaxation.
            # Keeping the old bit or setting it suffices, even on repeat cuts.
            if clear:
                y |= (y & clear) << cut
            pending[cost + price] |= y

    packed = sum(x << (i * bits) for i, x in enumerate(digits))
    for shift, low in planes:
        delta = (packed ^ (packed >> shift)) & low
        packed ^= delta | (delta << shift)
    data = packed.to_bytes(bits, 'little')
    table = bytearray(bits)
    step = bits // 8
    for i in range(8):
        table[i::8] = data[i*step:(i+1)*step]
    return tuple(table)


def pattern(p):
    last = len(p) - 1
    return (p.index(last) << last) | sum(
        1 << i for i in range(last) if abs(p[i] - p[i+1]) != 1)


layouts = {}


def solve(start, prices):
    n = len(start)
    if start == bytes(range(n)):
        return 0
    if n not in layouts:
        layouts[n] = layout(n)
    rows, adjacent, *plan = layouts[n]
    dist = distances(n, prices, *plan)
    inverse = bytes(start.index(i) for i in range(n))
    a, b = pattern(start), pattern(inverse)
    # Reversing a flip word solves the inverse for exactly the same cost.
    if dist[a] > dist[b]:
        start, a, b = inverse, b, a
    shift = n - 1
    mask = (1 << shift) - 1
    goal = shift << shift
    moves = [[(k, price, (k-1-j if j < k else j) << shift)
              for k, price in enumerate(prices, 2)] for j in range(n)]
    # Greedy placement uses each length once plus at most n-2 setup flips.
    # A generated child pays at most one more flip and has h <= cap.
    peak = max(prices)
    cap = sum(prices) + (n - 2) * peak
    infinity = 2 * cap + peak + 1
    # Each bucket is a stack linked through the last field of each entry.
    # Keep the current stack local, including zero-increase successors.
    bins = [None] * infinity
    bins[dist[b]] = (start, 0, a, b, 0, None)
    seen = {}
    for f, todo in enumerate(bins):
        bins[f] = None
        while todo:
            parent, g, a, b, last, todo = todo
            if a == goal:
                return g
            # Materialize only popped children. Reopen on a cheaper arrival.
            p = parent[last-1::-1] + parent[last:] if last else parent
            if seen.get(p, infinity) <= g:
                continue
            seen[p] = g
            first = adjacent[p[0]]
            for (k, price, base), (good, bad) in zip(moves[a >> shift], rows[a & mask]):
                if k == last:
                    continue
                cost = g + price
                if k == n:
                    t = (b & mask) | (p[0] << shift)
                    m = good
                else:
                    # Only the boundary pair changes in the inverse gap set.
                    v = p[k]
                    join = first[v]
                    m = good if join else bad
                    t = b ^ join ^ adjacent[v][p[k-1]]
                m += base
                left, right = dist[m], dist[t]
                d = cost + (right if right > left else left)
                # The inverse bound can drop by more than the edge price.
                if d <= f:
                    todo = (p, cost, m, t, k, todo)
                else:
                    bins[d] = (p, cost, m, t, k, bins[d])


def main():
    source = os.environ.get("MAKEFUN_INPUT_DIR", "/input")
    target = os.environ.get("MAKEFUN_OUTPUT_DIR", "/output")
    name, = os.listdir(source)
    answers = []
    with open(os.path.join(source, name), "rb") as lines:
        for count in lines:
            for _ in range(int(count)):
                next(lines)  # size is also the length of the following permutation
                stack = bytes(int(x) - 1 for x in next(lines).split())
                answers.append(str(solve(stack, tuple(map(int, next(lines).split())))))
    with open(os.path.join(target, name[:-3] + ".out"), "wb") as out:
        out.write(("\n".join(answers) + "\n").encode())


if __name__ == "__main__":
    main()
