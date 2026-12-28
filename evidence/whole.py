import os

EMPTY = bytes(49 if i == 46 else 48 for i in range(256))
LETTERS = [bytes([i]) for i in range(65, 73)]
TABLES = [bytes(49 if i == j else 48 for i in range(256)) for j in range(65, 73)]

def sources(grid, c):
    for j in range(c):
        letter = LETTERS[j]
        p = grid.find(letter)
        if p < 0:
            continue
        mask = 0
        for _ in range(30):
            mask |= 1 << p
            p = grid.find(letter, p + 1)
            if p < 0:
                break
        else:
            mask = int(grid[::-1].translate(TABLES[j]), 2)
        yield j, mask

def solve(h, w, c, k, d, wrap, grid):
    s = w + 1
    span = s * (h - 1)
    top = (1 << w) - 1
    first = ((1 << (s*h)) - 1) // ((1 << s) - 1)
    off = w - 1
    free = int(grid.translate(EMPTY)[::-1], 2)
    counts = [0] * (c+1)
    fronts = list(sources(grid, c))
    for j, x in fronts:
        counts[j] = x.bit_count()
    for _ in range(k):
        seen = tie = 0
        claims = []
        for j, x in fronts:
            a = x << 1 | x >> 1
            if wrap:
                a |= (x & first) << off | (x >> off) & first
            if d == 8:
                x |= a
            a |= x << s | x >> s
            if wrap:
                a |= (x & top) << span | x >> span
            a &= free
            if a:
                tie |= seen & a
                seen |= a
                claims.append((j, a))
        if not seen:
            break
        free ^= seen
        if tie:
            counts[-1] += tie.bit_count()
            claims = [(j, x ^ (x & tie)) for j, x in claims]
        for j, x in claims:
            counts[j] += x.bit_count()
        fronts = claims
    return counts

def run(data):
    i = 0
    out = []
    while i < len(data):
        end = data.index(10, i)
        h, w, c, k, d, r = map(int, data[i:end].split())
        i = end + 1 + h * (w+1)
        out.extend(solve(h, w, c, k, d, r, data[end+1:i]))
    return '\n'.join(map(str,out)) + '\n'

if __name__ == '__main__':
    name, = os.listdir('/input')
    with open('/input/' + name, 'rb') as f:
        answers = run(f.read())
    with open('/output/' + name[:-3] + '.out', 'w', newline='\n') as f:
        f.write(answers)
