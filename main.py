"""Solve one sliding puzzle by locking pairs with projected BFS."""
import os


def solve(width, board):
    size = width * width
    if board == list(range(1, size)) + [0]:
        return ''
    edges = []
    for i in range(size):
        near = []
        if i >= width:
            near.append((i - width, 'U'))
        if i + width < size:
            near.append((i + width, 'D'))
        if i % width:
            near.append((i - 1, 'L'))
        if i % width < width - 1:
            near.append((i + 1, 'R'))
        edges.append(near)

    if width == 4:
        stages = [(1, 2), (3, 4), (5, 6), (7, 8), (9, 13), (10, 14), (11, 12, 15)]
    else:
        stages = [(1,), (2, 3), (4, 7), (5, 6, 8)]
    delta = {'U': -width, 'D': width, 'L': -1, 'R': 1}
    locked = set()
    blank = board.index(0)
    answer = ''
    for tiles in stages:
        goal = tuple(t - 1 for t in tiles)
        start = blank, tuple(board.index(t) for t in tiles)
        queue = [(start, '')]
        seen = {start}
        for (hole, positions), path in queue:
            if positions == goal:
                break
            for dest, direction in edges[hole]:
                if dest in locked:
                    continue
                result = tuple(hole if pos == dest else pos for pos in positions)
                state = dest, result
                if state not in seen:
                    seen.add(state)
                    queue.append((state, path + direction))
        else:
            raise ValueError('unsolvable')
        for direction in path:
            dest = blank + delta[direction]
            board[blank], board[dest] = board[dest], 0
            blank = dest
        locked.update(goal)
        answer += path
    return answer


if __name__ == '__main__':
    inputs = os.getenv('MAKEFUN_INPUT_DIR', '/input') + '/'
    outputs = os.getenv('MAKEFUN_OUTPUT_DIR', '/output') + '/'
    name, = os.listdir(inputs)
    with open(inputs + name, 'rb') as source:
        n, *cells = map(int, source.read().split())
    with open(outputs + name[:-3] + '.out', 'wb') as target:
        target.write((solve(n, cells) + '\n').encode())
