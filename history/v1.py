"""Conway's Life with a sparse frontier and a packed Boolean circuit."""
import os

TABLE = bytes.maketrans(b".#\n", b"010")


def sparse(data, height, width, steps, wrap):
    stride = width + 1
    live = set()
    i = data.find(b"#")
    while i >= 0:
        live.add(i)
        i = data.find(b"#", i + 1)
    area = height * stride
    for _ in range(steps):
        if not live:
            break
        counts = {}
        get = counts.get
        for i in live:
            x = i % stride
            left = i - 1 if x else (i + width - 1 if wrap else -1)
            right = i + 1 if x < width - 1 else (i - width + 1 if wrap else -1)
            up = area - stride if wrap and i < stride else -stride
            down = stride - area if wrap and i >= area - stride else stride
            for j in (left, i, right):
                if j >= 0:
                    if j != i:
                        counts[j] = get(j, 0) + 1
                    a, b = j + up, j + down
                    if a >= 0:
                        counts[a] = get(a, 0) + 1
                    if b < area:
                        counts[b] = get(b, 0) + 1
        live = {p for p, n in counts.items() if n == 3 or n == 2 and p in live}
    return len(live), sum((p // stride + 1) * 1000003 + p % stride + 1 for p in live)


def packed(data, height, width, steps, wrap):
    stride = width + 1
    total = height * stride
    rows = ((1 << total) - 1) // ((1 << stride) - 1)
    mask = rows * ((1 << width) - 1)
    state = int(data.translate(TABLE), 2) >> 1
    shift = total - stride
    for _ in range(steps):
        a, b = state << 1, state >> 1
        if wrap:
            a |= (state >> (width - 1)) & rows
            b |= (state & rows) << (width - 1)
        sides = a ^ b
        both = a & b
        odd = sides ^ state
        pair = both | (sides & state)
        u, d = odd << stride, odd >> stride
        v, e = pair << stride, pair >> stride
        if wrap:
            u |= odd >> shift
            d |= odd << shift
            v |= pair >> shift
            e |= pair << shift
        # Add the three low bits, then demand exactly one of four 2s.
        p = u ^ d
        carry = (u & d) | (p & sides)
        two = (v ^ e) ^ (carry ^ both)
        over = (v & e) | (carry & both)
        state = (state | (p ^ sides)) & two & (mask ^ (over & mask))
    live = state.bit_count()
    # The low bits are the bottom right. Accumulate moments by row.
    one = (1 << width) - 1
    checksum = 0
    for y in range(height, 0, -1):
        row = state & one
        state >>= stride
        checksum += row.bit_count() * (y * 1000003 + width)
        while row:
            bit = row & -row
            checksum -= bit.bit_length() - 1
            row ^= bit
    return live, checksum


def solve(data):
    header, grid = data.split(b"\n", 1)
    h, w, g, wrap = map(int, header.split())
    run = sparse if h * w > 500000 and grid.count(b"#") < 3000 else packed
    count, value = run(grid, h, w, g, wrap)
    return f"{count} {value % (1 << 64)}\n".encode()


if __name__ == "__main__":
    src = os.environ.get("MAKEFUN_INPUT_DIR", "/input")
    dst = os.environ.get("MAKEFUN_OUTPUT_DIR", "/output")
    name, = os.listdir(src)
    with open(os.path.join(src, name), "rb") as f:
        answer = solve(f.read())
    with open(os.path.join(dst, name[:-3] + ".out"), "wb") as f:
        f.write(answer)
