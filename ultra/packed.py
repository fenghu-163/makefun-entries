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
