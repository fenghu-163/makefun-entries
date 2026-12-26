"""Sort the numbered tiles with paired swaps. Cell numbers start at 1."""
import os


# With the blank home the pivot is just to its left. Its buffer is one
# row above the pivot (5 or 11). Forward word i swaps i with the pivot,
# then swaps the pivot and buffer. The reverse word undoes both swaps.
# These are legal walks to a square, around it, and back, with immediate
# reversals removed. An empty word still changes which table comes next.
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

    # The remaining permutation is even, so alternating the two tables
    # cancels every auxiliary swap in adjacent pairs.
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
    incoming = os.environ.get('MAKEFUN_INPUT_DIR', '/input')
    outgoing = os.environ.get('MAKEFUN_OUTPUT_DIR', '/output')
    filename, = os.listdir(incoming)
    # Each board fits in 40 bytes. Read it all without a buffered reader.
    with open(incoming + '/' + filename, 'rb', buffering=0) as puzzle:
        width, *tiles = map(int, puzzle.read().split())
    line = solve(width, tiles) + '\n'
    with open(outgoing + '/' + filename[:-3] + '.out', 'wb') as answer:
        answer.write(line.encode())
