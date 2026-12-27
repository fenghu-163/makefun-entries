"""Exact symmetric tours with two-ended search and a subset DP fallback."""
import os


def halfway(d):
    """Meet two paths at j. Each integer holds all endpoints in 25-bit lanes."""
    m = len(d) - 1
    half = m // 2
    full = (1 << m) - 1
    unit = (1 << (25*m)) // ((1 << 25) - 1)
    flags = unit << 24
    low = (1 << 24) - 1
    edges = [sum(w << (25*i) for i, w in enumerate(row[1:])) for row in d]
    dp = [0] * (full+1)
    dp[0] = edges[0]
    # A lane outside the internal set is the least path cost to that city.
    # Even unused lanes are sums of at most eight legal edge weights.
    best = low
    for mask in range(1, full+1):
        size = mask.bit_count()
        if size > half:
            continue
        rest = mask
        row = flags - unit
        while rest:
            bit = rest & -rest
            i = bit.bit_length()
            price = (dp[mask ^ bit] >> (25*(i-1))) & low
            trial = edges[i] + price*unit
            # A guard bit prevents borrow across lanes. Positive differences
            # lose their guard, negative ones are zeroed before subtraction.
            delta = (row | flags) - trial
            keep = delta & flags
            row -= delta & (keep - (keep >> 24))
            rest ^= bit
        dp[mask] = row
    # Meet only once all complementary rows are available.
    for mask, row in enumerate(dp):
        if mask.bit_count() != half:
            continue
        left = other = full ^ mask
        while left:
            bit = left & -left
            shift = 25*(bit.bit_length()-1)
            cost = ((row + dp[other ^ bit]) >> shift) & low
            if cost < best:
                best = cost
            left ^= bit
    return best


def separate(d):
    """Find inexpensive groups and set aside part of each crossing cost."""
    n = len(d)
    vals = sorted(x for i, row in enumerate(d) for x in row[:i])
    jump = 0
    for k in range(n - 1, len(vals)):
        x, y = vals[k - 1], vals[k]
        if y > 2*x and y - x > jump:
            gap, jump = y, y - x
    if not jump:
        return []
    groups = []
    for i, row in enumerate(d):
        part = {i}
        for other in groups.copy():
            if any(row[j] < gap for j in other):
                part.update(other)
                groups.remove(other)
        groups.append(part)
    if len(groups) == 1:
        return []

    # Choose nonnegative tolls using the extra cost of routing via a group.
    # Only the crossing count is needed for correctness.
    dist = [[min(d[i][j] for i in a for j in b) for b in groups] for a in groups]
    cuts = []
    for i, group in enumerate(groups):
        others = [j for j in range(len(groups)) if j != i]
        row = dist[i]
        extra = min(row[j] + row[k] - dist[j][k] for j in others for k in others)
        toll = extra // 2 - vals[n - 1]
        if toll > 0:
            cuts.append((sum(1 << j for j in group), toll))
            for j in others:
                dist[j][i] -= toll
                row[j] -= toll
    return cuts


def upper(d, start):
    """A feasible tour to beat, with a short 2-opt pass."""
    n = len(d)
    route = [start]
    left = set(range(n))
    left.remove(start)
    while left:
        x = min(left, key=d[route[-1]].__getitem__)
        route.append(x)
        left.remove(x)
    for _ in range(n):
        for i in range(n - 2):
            a, b = route[i - 1], route[i]
            u, v = d[a], d[b]
            w = u[b]
            for j in range(i + 1, n - 1):
                x, y = route[j], route[j + 1]
                if u[x] + v[y] < w + d[x][y]:
                    route[i:j + 1] = route[i:j + 1][::-1]
                    break
            else:
                continue
            break
        else:
            break
    return sum(d[route[i - 1]][j] for i, j in enumerate(route))


def tour(d):
    n = len(d)
    if n == 3:
        return d[0][1] + d[1][2] + d[2][0]
    if n == 4:
        a = d[0][1] + d[2][3]
        b = d[0][2] + d[1][3]
        c = d[0][3] + d[1][2]
        return a + b + c - max(a, b, c)

    # Recognize a tree metric by verifying each new leaf against every old
    # vertex. Every tree edge is traversed twice by an optimal round trip.
    cities = range(n)
    order = sorted(cities, key=d[0].__getitem__)
    length = 0
    for i in range(1, n):
        row = d[order[i]]
        prefix = order[:i]
        parent = min(prefix, key=row.__getitem__)
        w = row[parent]
        base = d[parent]
        if any(row[j] != base[j] + w for j in prefix):
            break
        length += w
    else:
        return 2*length

    # Additive edge costs give the same total for every permutation.
    first = d[0]
    shift = first[1] + first[2] - d[1][2]
    if all(d[i][j] == first[i] + first[j] - shift
           for i in range(2, n) for j in range(1, i)):
        return 2*sum(first) - (n - 2)*shift

    bits = [1 << i for i in cities]
    cuts = separate(d) if n >= 10 else []
    net = d
    if cuts:
        net = [row.copy() for row in d]
        for part, toll in cuts:
            for i in cities:
                if bits[i] & part:
                    for j in cities:
                        if not bits[j] & part:
                            net[i][j] -= toll
                            net[j][i] -= toll

    # Work in 32nds. All tours have degree two at every city, so any vertex
    # prices are valid. Center them near the second and third cheapest edges.
    prices = [sorted(row)[2]*16 for row in net]
    rounds = 3 if n >= 12 else 1
    for _ in range(rounds):
        for i, row in enumerate(net):
            opts = [x*32 - y for x, y in zip(row, prices)]
            opts[i] = 1 << 60
            opts.sort()
            prices[i] = (opts[1] + opts[2] + 2*prices[i]) // 4
    cost = [[x*32 - prices[i] - prices[j] for j, x in enumerate(row)]
            for i, row in enumerate(d)]
    reduced = cost
    if cuts:
        reduced = [[x*32 - prices[i] - prices[j] for j, x in enumerate(row)]
                   for i, row in enumerate(net)]
        cuts = [(part, toll*32) for part, toll in cuts]
    near = [sorted((w, bits[j], j) for j, w in enumerate(row) if i != j)
            for i, row in enumerate(reduced)]
    start = max(cities, key=lambda i: near[i][2][0] - near[i][0][0])
    best = 32*upper(d, start) if n >= 10 else 1 << 60
    # The sum of the two cheapest incidences per vertex counts a tour twice.
    if sum(row[0][0] + row[1][0] for row in near) + 4*sum(prices) >= 2*best:
        return best // 32

    # Edge bit k is the k-th cheapest reduced edge. Prim can then select a
    # minimum crossing edge by isolating the low bit of a cut.
    edges = sorted((row[j], i, j) for i, row in enumerate(reduced) for j in range(i))
    incident = [0]*n
    weights = []
    pair = []
    for k, (w, i, j) in enumerate(edges):
        incident[i] |= 1 << k
        incident[j] |= 1 << k
        weights.append(w)
        pair.append(bits[i] | bits[j])
    trees = {}
    seen = {}
    nodes = 0
    limit = 2500 if n <= 14 else 10000
    twins = [0]*n
    # In tie-heavy graphs, identical off-pair distances make a pair
    # interchangeable. Keep just its lowest-index unseen representative.
    if len(set(first)) <= n // 2:
        for i, row in enumerate(d):
            for j in range(i):
                if j and row[0] != first[j]:
                    continue
                if all(row[k] == d[j][k] for k in cities if k != i and k != j):
                    twins[i] |= bits[j]

    def visit(a, b, mask, paid, allowed):
        nonlocal best, nodes
        nodes += 1
        if nodes > limit:
            raise OverflowError
        if mask & (mask - 1) == 0:
            x = mask.bit_length() - 1
            value = paid + cost[a][x] + cost[b][x]
            if value < best:
                best = value
            return

        # The unseen cities must form a path and therefore a spanning tree.
        bound = trees.get(mask)
        if bound is None:
            component = mask & -mask
            border = incident[component.bit_length() - 1]
            total = 0
            while component != mask:
                choices = border & allowed
                k = (choices & -choices).bit_length() - 1
                total += weights[k]
                bit = pair[k] & ~component
                component |= bit
                border ^= incident[bit.bit_length() - 1]
            trees[mask] = bound = total
        if cuts:
            for part, value in cuts:
                inside = part & bits[a]
                if bool(inside) != bool(part & bits[b]):
                    bound += value
                elif mask & (~part if inside else part):
                    bound += 2*value

        # Attach distinct ends to the remaining path. Improvement is at
        # least 32 units because the original tour costs are integers.
        for ca, ba, _ in near[a]:
            if ba & mask:
                break
        for cb, bb, _ in near[b]:
            if bb & mask:
                break
        floor = paid + bound + 32
        if floor + ca + cb > best:
            return
        # Reversing the existing path leaves the completion problem unchanged.
        ends = (a << 4) | b if a < b else (b << 4) | a
        key = (mask << 8) | ends
        if seen.get(key, 1 << 60) <= paid:
            return
        seen[key] = paid
        left = mask ^ ba
        for second_a, bit, _ in near[a]:
            if bit & left:
                break
        left = mask ^ bb
        for second_b, bit, _ in near[b]:
            if bit & left:
                break
        if second_a - ca < second_b - cb:
            a, b = b, a
            cb, bb, second_b = ca, ba, second_a
        for w, bit, i in near[a]:
            if floor + w + cb > best:
                break
            if bit & mask and not twins[i] & mask and (bit != bb or floor + w + second_b <= best):
                visit(i, b, mask ^ bit, paid + cost[a][i], allowed & ~incident[i])

    remaining = ((1 << n) - 1) ^ bits[start]
    available = ((1 << len(edges)) - 1) ^ incident[start]
    try:
        visit(start, start, remaining, 2*sum(prices), available)
    except OverflowError:
        # Bound the cost of poor relaxations. Discard partial search results.
        return halfway(d)
    return best // 32


def solve(data):
    lines = iter(data.splitlines())
    answers = []
    for _ in range(int(next(lines))):
        d = [list(map(int, next(lines).split())) for _ in range(int(next(lines)))]
        answers.append(str(tour(d)))
    return ('\n'.join(answers) + '\n').encode()


def main():
    src = os.environ.get('MAKEFUN_INPUT_DIR', '/input')
    dst = os.environ.get('MAKEFUN_OUTPUT_DIR', '/output')
    for name in os.listdir(src):
        if name.endswith('.in'):
            with open(src + '/' + name, 'rb') as f:
                result = solve(f.read())
            with open(dst + '/' + name[:-3] + '.out', 'wb') as f:
                f.write(result)


if __name__ == '__main__':
    main()
