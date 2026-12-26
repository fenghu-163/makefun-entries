import os


def axis_masks(ice, step):
    links = ice & (ice >> step)
    ends = links ^ (links << step)
    levels = []
    while links:
        levels.append((links, step))
        links &= links >> step
        step *= 2
    return ends, levels


def reach(points, levels):
    for links, shift in levels:
        points |= ((points & links) << shift) | ((points >> shift) & links)
    return points


def batch(items, stride, answers):
    # A row of wall bits isolates consecutive boards. Byte alignment
    # lets us reduce hits per board without repeated large integer shifts.
    chunks = []
    spans = []
    offset = 0
    for index, board in items:
        size = (len(board) + stride + 7) // 8
        chunks.append(board.ljust(size*8, b'#'))
        spans.append((index, offset, offset+size))
        offset += size
    raw = b''.join(chunks)[::-1]
    ice, front, goal = (int(raw.translate(table), 2) for table in TABLES)
    he, h = axis_masks(ice, 1)
    ve, v = axis_masks(ice, stride)
    back = reach(goal, h) | reach(goal, v)
    forward_seen, backward_seen = front, back
    depth = 1
    while front and back:
        hits = front & backward_seen if depth % 2 == 0 else back & forward_seen
        if hits:
            packed = hits.to_bytes(offset, 'little')
            pending = []
            for i, start, stop in spans:
                if packed[start:stop].strip(b'\0'):
                    answers[i] = depth
                else:
                    pending.append((i, start, stop))
            spans = pending
            if not spans:
                break
        depth += 1
        if depth % 2 == 0:
            front = ((reach(front, h) & he) | (reach(front, v) & ve)) & ~forward_seen
            forward_seen |= front
        else:
            back = (reach(back & he, h) | reach(back & ve, v)) & ~backward_seen
            backward_seen |= back


TABLES = [bytes.maketrans(b'#.SG\n', bits) for bits in (b'01110', b'00100', b'00010')]


def solve(stream):
    buckets = {}
    answers = []
    for count in stream:
        for _ in range(int(count)):
            height, width = map(int, stream.readline().split())
            stride = width + 1
            buckets.setdefault(stride, []).append((len(answers), stream.read(height*stride)))
            answers.append(-1)
    for stride, items in buckets.items():
        for start in range(0, len(items), 128):
            batch(items[start:start+128], stride, answers)
    return answers


if __name__ == '__main__':
    source = os.environ.get('MAKEFUN_INPUT_DIR', '/input')
    target = os.environ.get('MAKEFUN_OUTPUT_DIR', '/output')
    name = next(n for n in os.listdir(source) if n.endswith('.in'))
    with open(os.path.join(source, name), 'rb') as stream:
        result = solve(stream)
    with open(os.path.join(target, name[:-3] + '.out'), 'wb') as output:
        output.write(('\n'.join(map(str, result)) + '\n').encode())
