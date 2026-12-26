"""Exact symmetric tours by meeting two Held-Karp paths at the middle city."""
import os


def tour(d):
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


def solve(data):
    numbers = iter(map(int, data.split()))
    answers = []
    for _ in range(next(numbers)):
        cities = range(next(numbers))
        d = [[next(numbers) for j in cities] for i in cities]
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
