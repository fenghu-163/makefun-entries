"""Exact B3/S23 on finite and toroidal rectangles."""
import os

TABLE = bytes.maketrans(b".#\n", b"010")


def evolve(x, h, w, g, wrap):
    """One bit per cell. The low end holds row zero, column zero."""
    stride = w + 1
    unit = (1 << w) - 1
    rows = int((b"0" * w + b"1") * h, 2)
    mask = (rows << w) - rows
    if wrap:
        total = h * stride
        rows |= 1 << total
        shift = (h - 1) * stride
    seen = {} if g > 1500 else None

    for i in range(g):
        if seen is not None and not i & 31:
            old = seen.get(x)
            if old is not None:
                return evolve(x, h, w, (g - i) % (i - old), wrap)
            if len(seen) < 1024:
                seen[x] = i

        # Duplicate row zero so downward reads include the seam.
        z = x | ((x & unit) << total) if wrap else x
        left, right = z << 1, z >> 1
        if wrap:
            left |= (z >> (w - 1)) & rows
            right |= (z & rows) << (w - 1)

        # Horizontal pairs at the centre and triples above and below.
        side = left ^ right
        double = left & right
        low = side ^ z
        high = double | (side & z)
        a, b = low >> stride, low << stride
        c, d = high >> stride, high << stride
        if wrap:
            b |= low >> shift
            d |= high >> shift

        # The eight neighbours must supply exactly one 2. The low bit
        # must be set for a birth, while a survivor accepts either value.
        ab = a ^ b
        carry = (a & b) | (side & ab)
        candidate = (c ^ d ^ carry ^ double) & ((side ^ ab) | x) & mask
        x = candidate ^ (candidate & ((c & d) | (carry & double)))
    return x


def band(x, w, g):
    """On a three-row torus each 3x3 window includes three whole columns."""
    mask = (1 << w) - 1
    stride = w + 1
    a = x & mask
    b = (x >> stride) & mask
    c = x >> (2 * stride)
    lo = a ^ b ^ c
    hi = (a & b) | ((a ^ b) & c)
    s = w - 1
    # Each column is born in full at sum 3, preserved at 4, else cleared.
    # Once a column is uniform it can never become partial again.
    while g and lo != hi:
        u, v = (lo << 1) | (lo >> s), (lo >> 1) | ((lo & 1) << s)
        p, q = (hi << 1) | (hi >> s), (hi >> 1) | ((hi & 1) << s)
        uv = u ^ v
        ones = uv ^ lo
        carry = (u & v) | (uv & lo)
        pq = p ^ q
        mid = hi ^ carry
        twos = pq ^ mid
        fours = (p & q) ^ (hi & carry) ^ (pq & mid)
        # 8 and 9 have neither a two nor a four in their binary sum.
        fill = ones & twos & (mask ^ (fours & mask))
        keep = fours & (mask ^ ((ones | twos) & mask))
        lo, hi = fill | (lo & keep), fill | (hi & keep)
        g -= 1
    if g:
        # Only full or empty columns remain. Exactly one of three must be full.
        for _ in range(g):
            u = (lo << 1) | (lo >> s)
            v = (lo >> 1) | ((lo & 1) << s)
            lo = (u ^ v ^ lo) & (mask ^ (u & v))
        return lo | (lo << stride) | (lo << (2 * stride))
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
