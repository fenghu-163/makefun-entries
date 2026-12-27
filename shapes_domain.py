def load_cage(pos, raw, occupied, cells, claims, pairs, block, clash):
    m = len(pos)
    if m == 2:
        pair = pairs.get(raw)
        if pair is None:
            cols = raw.split()
            pairs[raw] = pair = cols, tuple(zip(*cols))
        cols, digits = pair
        a, b = claims[pos[0]], claims[pos[1]]
        masks = [a[x] | b[y] for x, y in digits]
        return cols, masks, [v for v in masks if not v & occupied and v.bit_count() == 4]

    cols = raw.split()
    vector = len(cols) > m
    if vector:
        # Each position has one bit for its row and one for its column.
        # A pair with a common bit must differ. Compare the geometry with
        # precomputed digit equality flags for all tuples at once.
        a, b, c, d = (cells[p] for p in pos[:4])
        shape = (bool(a & b) + 2*bool(a & c) + 4*bool(a & d) +
                 8*bool(b & c) + 16*bool(b & d) + 32*bool(c & d))
        reject = int.from_bytes(cols[m].translate(clash[shape]))
        if m == 5:
            e = cells[pos[4]]
            shape = bool(a & e) + 2*bool(b & e) + 4*bool(c & e) + 8*bool(d & e)
            reject |= int.from_bytes(cols[6].translate(clash[shape]))
        for p, col in zip(pos, cols):
            used = (occupied >> (p & 56)) | (occupied >> (64 + (p & 7)*8))
            reject |= int.from_bytes(col.translate(block[used & 255]))
        width = len(cols[0])
        size = (width+1)*m
        mark = int.from_bytes((reject.to_bytes(width)+b'\0')*m)
        masked = mark | int.from_bytes(raw[:size])
        cols = masked.to_bytes(size).translate(None, b'\xff').split()
    if m == 3:
        a, b, c = claims[pos[0]], claims[pos[1]], claims[pos[2]]
        masks = [a[x] | b[y] | c[z] for x,y,z in zip(*cols)]
    elif m == 4:
        a, b, c, d = [claims[p] for p in pos]
        masks = [a[x] | b[y] | c[z] | d[w] for x,y,z,w in zip(*cols)]
    else:
        a, b, c, d, e = [claims[p] for p in pos]
        masks = [a[x] | b[y] | c[z] | d[w] | e[t] for x,y,z,w,t in zip(*cols)]
    if vector:
        return cols, masks, masks
    width = 2*m
    return cols, masks, [v for v in masks if not occupied & v and v.bit_count() == width]
