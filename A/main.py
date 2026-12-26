import os


def distance(board, stride):
    r, c = divmod(board.index(b'S'), stride)
    gr, gc = divmod(board.index(b'G'), stride)
    # Each layer enters segments on the opposite axis at both ends.
    horizontal = [(r, c)]
    vertical = [(c, r)]
    seen = set()
    depth = 0
    while horizontal or vertical:
        depth += 1
        new_h, new_v = [], []
        for axis, layer, target, goal, dest in (
            (0, horizontal, gr, gc, new_v),
            (1, vertical, gc, gr, new_h),
        ):
            for line, pos in layer:
                if axis:
                    strip = board[line::stride]
                else:
                    strip = board[line*stride:(line+1)*stride]
                lo = strip.rfind(b'#', 0, pos) + 1
                hi = strip.find(b'#', pos)
                if hi < 0:
                    hi = len(strip)
                if hi <= lo + 1:
                    continue
                if line == target and lo <= goal < hi:
                    return depth
                key = axis, line, lo
                if key not in seen:
                    seen.add(key)
                    dest.append((lo, line))
                    dest.append((hi-1, line))
        horizontal, vertical = new_h, new_v
    return -1


def solve(stream):
    answers = []
    for count in stream:
        for _ in range(int(count)):
            height, width = map(int, stream.readline().split())
            board = stream.read(height * (width+1)).replace(b'\n', b'#')
            answers.append(distance(board, width+1))
    return answers


if __name__ == '__main__':
    source = os.environ.get('MAKEFUN_INPUT_DIR', '/input')
    target = os.environ.get('MAKEFUN_OUTPUT_DIR', '/output')
    name = next(n for n in os.listdir(source) if n.endswith('.in'))
    with open(os.path.join(source, name), 'rb') as stream:
        result = solve(stream)
    with open(os.path.join(target, name[:-3] + '.out'), 'wb') as output:
        output.write(('\n'.join(map(str, result)) + '\n').encode())
