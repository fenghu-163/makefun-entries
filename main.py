"""Minimum-cost pancake flips by A* with two views of a weighted relaxation."""
import os


def layout(n):
    """Price-independent transitions, shared by all stacks of a given size."""
    width = 1 << (n - 1)
    size = n * width
    bits = (size + 7) & -8
    full = (1 << size) - 1
    moves = []
    columns = [[None] * size, [None] * size]  # flip lengths start at 2
    for k in range(2, n + 1):
        cut = 1 << (k - 1)
        # In the search, reverse k-1 gap bits and replace the cut bit.
        rev = [0]
        for i in range(1, k):
            rev += [x + (cut >> i) for x in rev]
        # Tabulate the new position and both possible boundary outcomes.
        # Masks differing only at the old cut have identical successors.
        column = []
        for pos in range(n):
            base = (k - 1 - pos if pos < k else pos) * width
            if k == n:
                column.extend([(base + x, base + x) for x in rev])
            else:
                for y in range(base, base + width, 2 * cut):
                    column.extend([(y + x, y + cut + x) for x in rev] * 2)
        columns.append(column)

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
    return list(zip(*columns)), adjacent, moves, flip, planes, bits


def distances(n, prices, moves, flip, planes, bits, roots):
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
        # Set a bit in each plane selected by this layer's cost.
        if cost & 1:
            digits[0] |= x
        if cost & 2:
            digits[1] |= x
        if cost & 4:
            digits[2] |= x
        if cost & 8:
            digits[3] |= x
        if cost & 16:
            digits[4] |= x
        if cost & 32:
            digits[5] |= x
        if cost & 64:
            digits[6] |= x
        if cost & 128:
            digits[7] |= x
        if seen & roots == roots:
            # All unsettled states cost at least cost+1. Clipping every
            # distance at that value also preserves monotonicity under
            # adding gaps, which the deferred expansions rely on.
            missing = all_states ^ seen
            for i in range((cost + 1).bit_length()):
                if (cost + 1) & (1 << i):
                    digits[i] |= missing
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
    inverse = bytes(start.index(i) for i in range(n))
    a, b = pattern(start), pattern(inverse)
    dist = distances(n, prices, *plan, (1 << a) | (1 << b))
    # Reversing a flip word solves the inverse for exactly the same cost.
    if dist[a] > dist[b]:
        start, a, b = inverse, b, a
    shift = n - 1
    mask = (1 << shift) - 1
    goal = shift << shift
    # Full reversal changes the bottom value. For shorter flips the
    # inverse pattern can get cheaper only if a new adjacent pair forms.
    head = [i << shift for i in range(n)]
    whole = prices[-1]
    moves = [(k, price, k - 1) for k, price in enumerate(prices[:-1], 2)]
    threshold = 4
    costly = [move for move in moves if move[1] >= threshold]
    delay = min((move[1] for move in costly), default=0)
    immediate = [[move for move in moves if move[0] != prev] for prev in range(n + 1)]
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
            if last < 0:
                # A complemented length resumes the same parent at the
                # lower bound for all its unexamined non-joining flips.
                p = parent
                if seen[p] < g:
                    continue
                last = ~last
                row = rows[a]
                first = adjacent[p[0]]
                for k, price, prev in costly:
                    if k == last:
                        continue
                    v = p[k]
                    if first[v]:  # joins were examined on the first visit
                        continue
                    m = row[k][1]
                    t = b ^ adjacent[v][p[prev]]
                    cost = g + price
                    left, right = dist[m], dist[t]
                    d = cost + (right if right > left else left)
                    if d <= f:
                        todo = (p, cost, m, t, k, todo)
                    else:
                        bins[d] = (p, cost, m, t, k, bins[d])
                continue

            # Materialize only popped children. Reopen on a cheaper arrival.
            p = parent[last-1::-1] + parent[last:] if last else parent
            if seen.get(p, infinity) <= g:
                continue
            seen[p] = g
            top = p[0]
            row = rows[a]
            # Without a join the inverse gaps stay the same or grow.
            # Thus one queue entry covers the whole expensive group.
            when = g + dist[b] + delay
            if when > f:
                bins[when] = (p, g, a, b, ~last, bins[when])
                cutoff = threshold
            else:
                cutoff = 10
            if last != n:
                m = row[n][0]
                t = (b & mask) | head[top]
                cost = g + whole
                left, right = dist[m], dist[t]
                d = cost + (right if right > left else left)
                if d <= f:
                    todo = (p, cost, m, t, n, todo)
                else:
                    bins[d] = (p, cost, m, t, n, bins[d])
            first = adjacent[top]
            for k, price, prev in immediate[last]:
                v = p[k]
                join = first[v]
                if join:
                    m = row[k][0]
                    t = b ^ join ^ adjacent[v][p[prev]]
                elif price >= cutoff:
                    continue
                else:
                    m = row[k][1]
                    t = b ^ adjacent[v][p[prev]]
                cost = g + price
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
    # One file per process. Search entries point only to older entries
    # and immutable stacks, so reference counting reclaims them promptly.
    import gc
    gc.disable()
    main()
