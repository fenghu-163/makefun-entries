"""Exact B3/S23 on finite and toroidal rectangles."""
import os

TABLE = bytes.maketrans(b".#\n", b"010")


def evolve(x, h, w, g, wrap):
    """A row has a zero separator. On a torus copy both end rows before adding."""
    stride = w + 1
    rows = int((b"0" * w + b"1") * h, 2)
    mask = (rows << w) - rows
    offset = stride if wrap else 0
    if wrap:
        span = h * stride
        first = ((1 << w) - 1) << stride
        rows |= 1 << span | 1 << (span + stride)
        x <<= stride
        mask <<= stride
    seen = {} if g > 1500 else None

    for i in range(g):
        if seen is not None and not i & 31:
            old = seen.get(x)
            if old is not None:
                return evolve(x >> offset, h, w, (g - i) % (i - old), wrap)
            if len(seen) < 1024:
                seen[x] = i

        if wrap:
            x |= (x >> span) | ((x & first) << span)
        left, right = x << 1, x >> 1
        if wrap:
            left |= (x >> (w - 1)) & rows
            right |= (x & rows) << (w - 1)

        # Pair at the centre and triples one row above and below.
        side = left ^ right
        double = left & right
        low = side ^ x
        high = double | (side & x)
        a, b = low >> stride, low << stride
        c, d = high >> stride, high << stride
        ab = a ^ b
        carry = (a & b) | (side & ab)

        # Odd parity with just one nonempty pair means exactly one two.
        # A birth also needs odd neighbour count. A survivor accepts 2 or 3.
        one = ((c | d) ^ (carry | double)) & (c ^ d ^ carry ^ double)
        x = one & ((side ^ ab) | x) & mask
    return x >> offset


def band(x, w, g):
    """On a three-row torus each window contains three whole columns."""
    mask = (1 << w) - 1
    stride = w + 1
    a, b, c = x & mask, (x >> stride) & mask, x >> (2 * stride)
    lo = a ^ b ^ c
    hi = (a & b) | ((a ^ b) & c)
    s = w - 1
    while g:
        partial = lo ^ hi
        old = lo
        u, v = (lo << 1) | (lo >> s), (lo >> 1) | ((lo & 1) << s)
        p, q = (hi << 1) | (hi >> s), (hi >> 1) | ((hi & 1) << s)
        uv = u ^ v
        ones = uv ^ lo
        carry = (u & v) | (uv & lo)
        pq = p ^ q
        mid = hi ^ carry
        twos = pq ^ mid
        fours = (p & q) ^ (hi & carry) ^ (pq & mid)
        # Of totals 0..9, only 3 and 4 have both low bits opposite bit 2.
        valid = (ones ^ fours) & (twos ^ fours) & mask
        lo, hi = (lo | ones) & valid, (hi | ones) & valid
        g -= 1

        # Cache an unchanged partial region and its one-column border.
        # A partial column can only keep its original cells or become uniform.
        if lo ^ hi != partial:
            continue
        near = ((partial << 1) | (partial >> s) |
                (partial >> 1) | ((partial & 1) << s)) & mask
        if (lo ^ old) & near:
            continue
        full = lo & hi
        border = full & near
        free = mask ^ (near | partial)
        while g:
            u = (full << 1) | (full >> s)
            v = (full >> 1) | ((full & 1) << s)
            # An empty border cannot be born from one partial and one uniform
            # neighbour. A full border can die if its outer neighbour fills.
            if (u | v) & border:
                break
            full = ((u ^ v ^ full) & (mask ^ (u & v)) & free) | border
            g -= 1
        lo, hi = full | (lo & partial), full | (hi & partial)

    full, partial = lo & hi, lo ^ hi
    return ((full | (partial & a)) | ((full | (partial & b)) << stride)
            | ((full | (partial & c)) << (2 * stride)))


def moments(x, h, w):
    """Evaluate the checksum with one popcount per row and column bit."""
    stride = w + 1
    unit = (1 << w) - 1
    data = x.to_bytes((h * stride + 7) // 8, 'little')
    masks = []
    bit = 1
    while bit < w:
        repeat = (w + 2 * bit - 1) // (2 * bit)
        pattern = (b'0' * bit + b'1' * bit) * repeat
        masks.append((bit, int(pattern[:w][::-1], 2)))
        bit *= 2
    total = 0
    for y in range(h):
        i = y * stride
        row = (int.from_bytes(data[i >> 3:(i + w + 7) >> 3], 'little') >> (i & 7)) & unit
        if row:
            total += ((y + 1) * 1000003 + 1) * row.bit_count()
            for bit, m in masks:
                total += bit * (row & m).bit_count()
    return x.bit_count(), total


def islands(points, distance):
    """Split on a clear strip, alternating axes until no cut remains."""
    work = [(points, 0, True)]
    while work:
        pts, axis, retry = work.pop()
        pts.sort(key=lambda p: p[axis])
        start = 0
        previous = pts[0][axis]
        for j, p in enumerate(pts):
            pos = p[axis]
            if pos - previous > distance:
                work.append((pts[start:j], 1 - axis, True))
                start = j
            previous = pos
        if start:
            work.append((pts[start:], 1 - axis, True))
        elif retry:
            work.append((pts, 1 - axis, False))
        else:
            yield pts


def sparse(pts, h, w, g, wrap):
    """Batch bounded-speed light cones. Cache equal patches by translation."""
    cache = {}
    while pts and g:
        n = min(32, g)
        pad = n if wrap else 0
        if wrap:
            # On a torus a width-n copy on each side supplies *all*
            # dependencies of the original rectangle for the next n steps.
            pts += [(r + h if r < n else r - h, c)
                    for r, c in pts if r < n or r >= h - n]
            pts += [(r, c + w if c < n else c - w)
                    for r, c in pts if c < n or c >= w - n]

        result = []
        for group in islands(pts, 2 * n):
            ys, xs = zip(*group)
            top = max(min(ys) - n, -pad)
            left = max(min(xs) - n, -pad)
            height = min(max(ys) + n + 1, h + pad) - top
            width = min(max(xs) + n + 1, w + pad) - left
            stride = width + 1
            board = 0
            for y, x in group:
                board |= 1 << ((y - top) * stride + x - left)
            key = (board, height, width, n)
            local = cache.get(key)
            if local is None:
                board = evolve(board, height, width, n, False)
                local = []
                rowmask = (1 << width) - 1
                y = 0
                while board:
                    row = board & rowmask
                    while row:
                        b = row & -row
                        local.append((y, b.bit_length() - 1))
                        row ^= b
                    board >>= stride
                    y += 1
                if len(group) < 20 and len(cache) < 512:
                    cache[key] = local
            for y, x in local:
                r, c = top + y, left + x
                if 0 <= r < h and 0 <= c < w:
                    result.append((r, c))
        pts = result
        g -= n
    return len(pts), sum((r + 1) * 1000003 + c + 1 for r, c in pts)


def simulate(data, h, w, g, wrap):
    if h * w >= 250000 and min(h, w) >= 64:
        pts = []
        i = data.find(b"#")
        while i >= 0 and len(pts) < 1600:
            pts.append(divmod(i, w + 1))
            i = data.find(b"#", i + 1)
        if i < 0:
            return sparse(pts, h, w, g, wrap)
    # Reverse before parsing to put the first grid cell at bit zero.
    board = int(data.translate(TABLE)[::-1], 2)
    if h == 3 and wrap:
        return moments(band(board, w, g), h, w)
    return moments(evolve(board, h, w, g, wrap), h, w)


def answer(header, grid):
    count, value = simulate(grid, *map(int, header.split()))
    return f"{count} {value % (1 << 64)}\n".encode()


def solve(data):
    return answer(*data.split(b"\n", 1))


if __name__ == "__main__":
    src = os.environ.get("MAKEFUN_INPUT_DIR", "/input")
    dst = os.environ.get("MAKEFUN_OUTPUT_DIR", "/output")
    name, = os.listdir(src)
    with open(os.path.join(src, name), "rb") as f:
        output = answer(f.readline(), f.read())
    with open(os.path.join(dst, name[:-3] + ".out"), "wb") as f:
        f.write(output)
