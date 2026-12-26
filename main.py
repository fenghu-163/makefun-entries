"""Count legal placements by subtracting a union of forbidden incidences."""
import os


# All ordered placements, as enumerated offline by build_tables.py.
SIZES = (0, 1, 0, 0, 2, 10, 4, 40, 92, 352, 724, 2680, 14200)


def count(n, k, blocked):
    population = SIZES[n]
    if k == 0:
        return population
    # Even ignoring attacks, every queen needs a distinct open square.
    if n <= 3 or k > n * (n - 1):
        return 0

    # Six lanes per printable byte. A cell holds an equal number of
    # bytes for the representatives and for their mirror partners.
    record = ((population + 11) // 12) * 2
    pitch = ((n + 1) // 2) * record + 1
    filename = __file__.removesuffix("main.py") + f"q{n}.txt"
    with open(filename, "rb", 0) as stream:
        index = stream.read(n * pitch)
    if len(index) != n * pitch or index[pitch - 1] != 10:
        raise ValueError("Rebuild the LF-delimited incidence table")

    # Each byte contributes a shared ASCII marker bit, plus its six
    # data bits. OR removes duplicates, including repeated markers.
    full_count = population + record
    excluded = 0
    for row, col in blocked:
        mirror = n - col - 1
        if col <= mirror:
            pos = row * pitch + col * record
            excluded |= int.from_bytes(index[pos:pos + record], "little")
        else:
            # Opposite byte order swaps orientations, even when the
            # forbidden cells themselves have no reflection symmetry.
            pos = row * pitch + mirror * record
            excluded |= int.from_bytes(index[pos:pos + record], "big")
    return full_count - excluded.bit_count()


inputs = os.getenv("MAKEFUN_INPUT_DIR", "/input")
outputs = os.getenv("MAKEFUN_OUTPUT_DIR", "/output")
case = os.listdir(inputs)[0]
with open(inputs + "/" + case, "rb", 0) as source:
    fields = map(int, source.read().split())
    n, k = next(fields), next(fields)
number = count(n, k, zip(fields, fields))
with open(outputs + "/" + case[:-3] + ".out", "wb", 0) as target:
    target.write(str(number).encode("ascii"))
