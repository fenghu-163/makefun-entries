"""Solve all boards in a Lights Out test. Each integer holds a row."""
import os


# One fixed-stride block per width, with heights 2..40 in order.
# See build_maps.py for the construction and the column-by-column check.
with open(os.path.join(os.path.dirname(__file__), 'maps.txt'), 'rb') as f:
    maps = f.read().replace(b'\r', b'')
offsets = [None, None]
pos = 0
for w in range(2, 41):
    size = w * ((w + 3) // 4)
    offsets.append((pos - 2 * size, size))
    pos += 39 * size + 1


def solve(data):
    lines = data.splitlines()
    answer = []
    shapes = {}
    i = 0
    while i < len(lines):
        header = lines[i]
        shape = shapes.get(header)
        if shape is None:
            height, width = map(int, header.split())
            mask = (1 << width) - 1
            stride = (width + 3) & ~3
            base, length = offsets[width]
            start = base + length * height
            matrix = int(maps[start:start + length], 16)
            shape = shapes[header] = height, width, mask, stride, matrix
        height, width, mask, stride, matrix = shape
        i += 1
        lights = [int(s, 2) for s in lines[i:i + height]]
        i += height
        # Zero top presses. Chasing each light down gives the residual
        # on a fictitious row just below the board.
        above = row = 0
        for light in lights:
            above, row = row, light ^ above ^ row ^ (row >> 1) ^ ((row << 1) & mask)
        # Each packed column of the generalized inverse gives the
        # contribution of one residual bit to the required first row.
        top = 0
        while row:
            k = row.bit_length() - 1
            top ^= matrix >> (k * stride)
            row ^= 1 << k
        above, row = 0, top & mask
        prefix = mask + 1
        for light in lights:
            answer.append(bin(row | prefix)[3:])
            above, row = row, light ^ above ^ row ^ (row >> 1) ^ ((row << 1) & mask)
    return ('\n'.join(answer) + '\n').encode()


def main():
    src = os.environ.get('MAKEFUN_INPUT_DIR', '/input')
    dst = os.environ.get('MAKEFUN_OUTPUT_DIR', '/output')
    for name in os.listdir(src):
        if name.endswith('.in'):
            with open(src + '/' + name, 'rb') as f:
                result = solve(f.read())
            with open(dst + '/' + name[:-3] + '.out', 'wb') as f:
                f.write(result)


if __name__ == '__main__':
    main()
