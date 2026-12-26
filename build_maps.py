"""Rebuild maps.txt using only the Lights Out rules. No puzzle data is read.

Each line describes a width w in 2..40. It concatenates 39 maps, for
heights 2..40. Each map is w columns (highest bit first), each column
padded to ceil(w/4) hexadecimal digits. The solver reads just the maps
it needs. This generator runs offline, outside the timed program.
"""
from pathlib import Path


def inverse(h, w):
    # Each element of row is a linear form in the first-row press bits.
    # Propagate on an empty board. At the end row represents the matrix A
    # that maps those bits to their effect at the bottom boundary.
    above = [0] * w
    row = [1 << i for i in range(w)]
    for _ in range(h):
        side = [0] + row + [0]
        above, row = row, [a ^ b ^ c ^ d for a, b, c, d in
                           zip(above, row, side, side[2:])]

    # Row-reduce [A | I]. Keep residuals symbolic so this step works once
    # for every solvable board of the same dimensions. Some A are singular.
    eq = [v | (1 << (i + w)) for i, v in enumerate(row)]
    pivot = {}
    for i in range(w):
        bit = 1 << i
        p = len(pivot)
        j = next((k for k in range(p, w) if eq[k] & bit), None)
        if j is None:
            continue
        pivot[i] = p
        eq[j], eq[p] = eq[p], eq[j]
        for k in range(w):
            if k != p and eq[k] & bit:
                eq[k] ^= eq[p]

    # Set free press bits to zero. Column j of G contributes the following
    # correction to the first-row presses when residual bit j is set.
    cols = [sum(1 << i for i, p in pivot.items() if eq[p] >> (j + w) & 1)
            for j in range(w)]

    # Prove A G A = A on each basis vector, even when A has no inverse.
    for j in range(w):
        rhs = sum((v >> j & 1) << i for i, v in enumerate(row))
        x = 0
        for k, col in enumerate(cols):
            if rhs >> k & 1:
                x ^= col
        assert all(((v & x).bit_count() ^ (v >> j)) & 1 == 0 for v in row)
    return cols


def build():
    blocks = []
    for w in range(2, 41):
        digits = (w + 3) // 4
        blocks.append(''.join(f'{col:0{digits}x}' for h in range(2, 41)
                              for col in reversed(inverse(h, w))))
    return ('\n'.join(blocks) + '\n').encode('ascii')


if __name__ == '__main__':
    Path(__file__).with_name('maps.txt').write_bytes(build())
