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
