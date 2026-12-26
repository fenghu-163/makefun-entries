"""Shortest single-cell paths on a 6 by 6 board."""
import os


def solve(board):
    # A state is a tuple of offsets in the vehicles' fixed lanes.
    # A is first, so the goal condition is just offsets[0] == 4.
    start = []
    masks = []
    for symbol in sorted(set(board) - {46}):
        head = board.index(symbol)
        size = board.count(symbol)
        step = (board.rindex(symbol) - head) // (size - 1)
        pos = head % 6 if step == 1 else head // 6
        start.append(pos)
        lane = head - pos * step
        shape = sum(1 << (lane + i * step) for i in range(size))
        masks.append(tuple(shape << (i * step) for i in range(7 - size)))

    start = tuple(start)
    frontier = [start]
    seen = {start}
    depth = 0
    while frontier:
        following = []
        for state in frontier:
            if state[0] == 4:
                return depth
            occupied = 0
            for table, pos in zip(masks, state):
                occupied |= table[pos]
            for index, (table, pos) in enumerate(zip(masks, state)):
                others = occupied ^ table[pos]
                for new in (pos - 1, pos + 1):
                    if 0 <= new < len(table) and not others & table[new]:
                        child = state[:index] + (new,) + state[index + 1:]
                        if child not in seen:
                            seen.add(child)
                            following.append(child)
        frontier = following
        depth += 1
    return -1


def batch(data):
    lines = data.splitlines()
    return ''.join(str(solve(b''.join(lines[i:i+6]))) + '\n'
                   for i in range(1, len(lines), 6))


if __name__ == '__main__':
    src = os.getenv('MAKEFUN_INPUT_DIR', '/input')
    dst = os.getenv('MAKEFUN_OUTPUT_DIR', '/output')
    name = os.listdir(src)[0]
    with open(os.path.join(src, name), 'rb') as f:
        answers = batch(f.read())
    with open(os.path.join(dst, name[:-3] + '.out'), 'w', newline='\n') as f:
        f.write(answers)
