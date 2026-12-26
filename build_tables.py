"""Reproduce the printable, mirror-folded queen incidence tables."""
from pathlib import Path


def half_boards(size):
    """List row-to-column permutations, choosing one per reflection pair."""
    full = (1 << size) - 1
    left = (1 << (size // 2)) - 1
    centre = (1 << (size // 2)) if size % 2 else 0
    prefix = []

    def search(free, se, sw):
        if free == 0:
            yield tuple(prefix)
            return
        candidates = free & ~(se | sw)
        # For odd sizes the queen in the middle can't choose a side.
        # In that branch row two breaks the tie, since its middle is used.
        if not prefix:
            candidates &= left | centre
        elif len(prefix) == 1 and free == full ^ centre:
            candidates &= left
        while candidates:
            chosen = candidates & -candidates
            candidates -= chosen
            prefix.append(chosen.bit_length() - 1)
            yield from search(free ^ chosen, (se | chosen) << 1, (sw | chosen) >> 1)
            prefix.pop()

    return list(search(full, 0, 0))


def build(size):
    """Interleave six slices of the enumeration so each byte stays printable."""
    solutions = half_boards(size)
    columns = (size + 1) // 2
    span = (len(solutions) + 5) // 6
    line = columns * span * 2
    grid = [bytearray([64]) * line for _ in range(size)]
    for index, permutation in enumerate(solutions):
        lane, offset = divmod(index, span)
        flag = 1 << lane
        for row, col in enumerate(permutation):
            reflected = size - 1 - col
            if col < columns:
                grid[row][col * 2 * span + offset] |= flag
            if reflected < columns:
                grid[row][(reflected + 1) * 2 * span - offset - 1] |= flag
    # The highest six-bit pattern would give DEL. Check all bytes for
    # this finite domain before writing any index for a given size.
    assert all(max(row) <= 126 for row in grid), size
    return 2 * len(solutions), b"".join(bytes(row) + b"\n" for row in grid)


if __name__ == "__main__":
    for n in range(4, 13):
        answer, table = build(n)
        outfile = Path(__file__).with_name(f"q{n}.txt")
        outfile.write_bytes(table)
        print(outfile.name, answer, len(table))
