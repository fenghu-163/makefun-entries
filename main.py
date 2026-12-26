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
    # Park the blank. After this prefix the permutation is even.
    end = n * n
    hole = board.index(0)
    down, right = divmod(end - 1 - hole, n)
    for _ in range(down):
        board[hole] = board[hole + n]
        hole += n
    board[hole:] = board[hole + 1:]
    board.insert(0, 0)

    # Factor each cycle into swaps with the hub. The hub's own cycle
    # goes first. In other cycles swap the first cell in and out again.
    hub = end - 1
    words = SMALL if n == 3 else LARGE
    moves = []
    for i in range(hub, 0, -1):
        j = board[i]
        if j != i:
            if i != hub:
                moves.append(words[len(moves) & 1][i])
                board[i] = hub
            while j != hub:
                moves.append(words[len(moves) & 1][j])
                board[j], j = j, board[j]
    return 'D' * down + 'R' * right + ''.join(moves)


if __name__ == '__main__':
    inputs = os.getenv('MAKEFUN_INPUT_DIR', '/input') + '/'
    outputs = os.getenv('MAKEFUN_OUTPUT_DIR', '/output') + '/'
    name, = os.listdir(inputs)
    with open(inputs + name, 'rb') as source:
        n, *cells = map(int, source.read().split())
    with open(outputs + name[:-3] + '.out', 'wb') as target:
        target.write((solve(n, cells) + '\n').encode())
