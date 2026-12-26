"""Sort the numbered tiles with paired swaps. Cell numbers start at 1."""
import os


# Each forward word swaps cell i with the hub, then the hub with its
# buffer. The inverse words perform those swaps in the opposite order.
# In particular swapping against the buffer itself needs no moves.
SMALL = (
    ('', 'UULDDLURULDDRUURDD', 'LUURDDLURULDDR', 'LURULDRDLUURDLDR',
     'LULURRDDLURULLDRDR', '', 'LURD', 'UULLDDRULURRDD'),
    ('', 'UULDDLUURDLDRUURDD', 'LUURDLDRUULDDR', 'LURULDDRULURDLDR',
     'LULURRDLDRUULLDRDR', '', 'ULDR', 'UULLDRDLUURRDD'),
)
LARGE = (
    ('', 'UUULLLDRURDDDLURULDDRUUULDLURRRDDD', 'UULLURDDDLURULDDRUUULDRRDD',
     'ULDLUURURDLDRUULDLDDRURD', 'UUULDDDRULURDDLUUURDDD',
     'UULDDLUULDRRULDLURDDRUURDD', 'UULDDLURULDDRUURDD', 'LUURDDLURULDDR',
     'LURULDRDLUURDLDR', 'UULLDLDRRULDLURURRDD', 'LULURRDDLURULLDRDR',
     '', 'LURD', 'UULLDDLURDRULLDRUURRDD', 'UULLDDRULURRDD'),
    ('', 'UUULLLDRURDDDLUURDLDRUUULDLURRRDDD', 'UULLURDDDLUURDLDRUUULDRRDD',
     'ULDLUURURDDLURULDLDDRURD', 'UUULDDDRUULDRDLUUURDDD',
     'UULDDLUULDRURDLLURDDRUURDD', 'UULDDLUURDLDRUURDD', 'LUURDLDRUULDDR',
     'LURULDDRULURDLDR', 'UULLDLDRURDLLURURRDD', 'LULURRDLDRUULLDRDR',
     '', 'ULDR', 'UULLDDLURRDLULDRUURRDD', 'UULLDRDLUURRDD'),
)


def solve(n, board):
    # Move the blank down, then right. Combine the rightward slides
    # and conversion to 1-based indices in one shift of the prefix.
    pivot = n * n - 1
    gap = board.index(0)
    rows, cols = divmod(pivot - gap, n)
    while gap + n <= pivot:
        board[gap] = board[gap + n]
        gap += n
    board[1:gap + 1] = board[:gap]
    result = ['D' * rows, 'R' * cols]

    # The first cycle starts with the tile already in the pivot.
    # Each later cycle borrows the pivot and returns it at the end.
    turn, back = SMALL if n == 3 else LARGE
    for start in range(pivot, 0, -1):
        tile = board[start]
        if tile == start:
            continue
        if start < pivot:
            result.append(turn[start])
            turn, back = back, turn
            board[start] = pivot
        while tile != pivot:
            result.append(turn[tile])
            turn, back = back, turn
            board[tile], tile = tile, board[tile]
    return ''.join(result)


if __name__ == '__main__':
    inputs = os.getenv('MAKEFUN_INPUT_DIR', '/input') + '/'
    outputs = os.getenv('MAKEFUN_OUTPUT_DIR', '/output') + '/'
    name, = os.listdir(inputs)
    with open(inputs + name, 'rb') as source:
        n, *cells = map(int, source.read().split())
    with open(outputs + name[:-3] + '.out', 'wb') as target:
        target.write((solve(n, cells) + '\n').encode())
