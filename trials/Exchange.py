"""Exact symmetric tours with incremental minimum 1-trees and a subset DP fallback."""
import os


def halfway(d):
    n = len(d)
    m = n - 1
    full = (1 << m) - 1
    half = m // 2
    # dp[mask][j] uses mask as internal vertices and ends at j+1.
    dp = [None] * (full + 1)
    dp[0] = d[0][1:]
    costs = [row[1:] for row in d[1:]]
    bits = [(1 << i, i) for i in range(m)]
    for mask in range(1, full + 1):
        if mask.bit_count() > half:
            continue
        prev = [(dp[mask ^ bit], i) for bit, i in bits if bit & mask]
        row = dp[mask] = [0] * m
        for bit, j in bits:
            if bit & mask:
                continue
            edges = costs[j]
            best = 16_000_001
            for prior, i in prev:
                value = prior[i] + edges[i]
                if value < best:
                    best = value
            row[j] = best

    best = 16_000_001
    for mask, row in enumerate(dp):
        if mask.bit_count() != half:
            continue
        other = full ^ mask
        for bit, j in bits:
            if bit & other:
                value = row[j] + dp[other ^ bit][j]
                if value < best:
                    best = value
    return best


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

    # Price every incidence in 32nds. Every cycle loses twice the price sum.
    prices = [16*sorted(row)[2] for row in d]
    for _ in range(3 if n >= 12 else 1):
        for i, row in enumerate(d):
            options = [w*32-p for w,p in zip(row, prices)]
            options[i] = 1 << 60
            options.sort()
            prices[i] = (options[1]+options[2]+2*prices[i]) // 4

    # A 1-tree is a spanning tree off a root, plus two root incidences.
    # Number edges by increasing price. A cut's low bit is its cheapest edge.
    edges = sorted((32*row[j]-prices[i]-prices[j], i, j)
                   for i, row in enumerate(d) for j in range(i))
    incident = [0]*n
    sides = []
    weights = []
    for k, (w, i, j) in enumerate(edges):
        incident[i] |= 1 << k
        incident[j] |= 1 << k
        sides.append((1 << i) | (1 << j))
        weights.append(w)

    def spread(mask):
        first = mask & -mask
        mask ^= first
        mask ^= mask & -mask
        return weights[(mask & -mask).bit_length()-1] - weights[first.bit_length()-1]

    root = max(cities, key=lambda i: spread(incident[i]))
    roots = incident[root]
    best = 32*upper(d,root)
    tree = roots & -roots
    tree |= (roots ^ tree) & -(roots ^ tree)
    total = 2*sum(prices) + weights[tree.bit_length()-1] + weights[(roots & -roots).bit_length()-1]
    remaining = ((1 << n)-1) ^ (1 << root)
    start = remaining & -remaining
    remaining ^= start
    border = incident[start.bit_length()-1]
    while remaining:
        cross = border & ~roots
        edge = cross & -cross
        k = edge.bit_length()-1
        tree |= edge
        total += weights[k]
        city = sides[k] & remaining
        remaining ^= city
        border ^= incident[city.bit_length()-1]

    budget = 1800 if n <= 14 else 6000

    def visit(tree, value, spare, fixed):
        nonlocal best, budget
        if value+32 > best:
            return
        budget -= 1
        if budget < 0:
            raise OverflowError
        largest = 2
        for i, mask in enumerate(incident):
            degree = (tree & mask).bit_count()
            if degree > largest:
                pivot = i
                largest = degree
        if largest == 2:
            # The connected 1-tree has n edges and hence all degrees two.
            best = value
            return

        # Split by the first incident tree edge omitted by the tour. Keeping
        # earlier ones preserves minimality, and an omitted edge takes one
        # cheapest legal exchange by the spanning-tree cut property.
        mask = incident[pivot]
        choices = (tree & mask) & ~fixed
        slots = 2 - (mask & fixed).bit_count()
        while choices and slots >= 0:
            k = choices.bit_length()-1
            edge = 1 << k
            if slots == 0:
                spare &= ~mask
            if edge & roots:
                replacements = spare & roots
            else:
                # XORing the stars of vertices on one side leaves just its cut.
                side = sides[k] ^ (1 << pivot)
                cut = incident[side.bit_length()-1]
                forest = (tree ^ edge) & ~roots
                while cut & forest:
                    j = (cut & forest).bit_length()-1
                    city = sides[j] & ~side
                    side |= city
                    cut ^= incident[city.bit_length()-1]
                replacements = spare & cut & ~roots
            if replacements:
                add = replacements & -replacements
                delta = weights[add.bit_length()-1] - weights[k]
                visit(tree ^ edge ^ add, value+delta, spare ^ add, fixed)
                if value+32 > best:
                    return
            fixed |= edge
            choices ^= edge
            slots -= 1

    try:
        visit(tree, total, ((1 << len(edges))-1) ^ tree, 0)
    except OverflowError:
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
