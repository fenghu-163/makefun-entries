"""Minimum knight distances on boards with blocked landing squares."""
import os

OPEN = bytes.maketrans(b"#.SG", b"0111")
FLAGS = bytes.maketrans(b"#.SG01", b"\0\1\1\1\0\1")


def corridor(board, p, s, g, prune):
    """Search a graph with few edges. No connectivity or tree assumption."""
    near, far = p - 2, p + 2
    left, right = 2*p - 1, 2*p + 1
    delta = near, far, left, right, -near, -far, -left, -right
    size = len(board)
    if prune:
        # Count in four-bit fields. No carry is possible even with the
        # bias of six. Bit 3 then marks at least two legal neighbours.
        keep = (1 << (4 * s)) | (1 << (4 * g))
        live = int(board[::-1].translate(OPEN), 16)
        bias = int.from_bytes(b"\x66" * ((size + 1) // 2), "big")
        shift = 4 * p
        for _ in range(3):
            side = (live >> 4) + (live << 4)
            wide = (live >> 8) + (live << 8)
            total = ((side >> (2*shift)) + (side << (2*shift)) +
                     (wide >> shift) + (wide << shift))
            live = (live & ((total + bias) >> 3)) | keep
        # Only digits 0 and 1 survive. The missing high fields are blocked.
        bits = int.from_bytes(hex(live)[2:].encode().translate(FLAGS), "big")
    else:
        bits = int.from_bytes(board.translate(FLAGS), "little")

    # Lay out the eight destinations in one byte, with reverse jumps
    # separated by four bits. Guards and implicit high zeros block edges.
    packed = ((bits >> (8*near)) | (bits >> (8*far-1)) |
              (bits >> (8*left-2)) | (bits >> (8*right-3)) |
              (bits << (8*near+4)) | (bits << (8*far+5)) |
              (bits << (8*left+6)) | (bits << (8*right+7)))
    exits = packed.to_bytes(size + right, "little")
    if not exits[s] or not exits[g]:
        return -1
    if exits[s].bit_count() != 1:
        s, g = g, s

    # A shortest path never immediately reverses. Traverse the unique
    # forced prefix before allocating any queue or distance labels.
    forced = [(0, 0)] * 256
    for bit, jump in enumerate(delta):
        forced[1 << bit] = jump, 1 << (bit ^ 4)
    pos = s
    incoming = length = 0
    while pos != g:
        choices = exits[pos] ^ incoming
        jump, incoming = forced[choices]
        if jump == 0:
            if not choices:
                return -1
            break
        length += 1
        pos += jump
    else:
        return length

    # FIFO search from the fork. A degree-two cell discovered by the
    # queue already has a labelled parent, so try its other exit directly.
    pair = [None] * 256
    for i, jump in enumerate(delta):
        for j in range(i):
            pair[(1 << i) | (1 << j)] = jump, delta[j]
    pair[exits[pos]] = None  # the root has no queue parent
    label = [0] * size
    label[pos] = length + 1  # zero means unseen
    queue = [pos]
    for pos in queue:
        options = exits[pos]
        two = pair[options]
        if two:
            x, y = two
            dest = pos + x
            if label[dest]:
                dest = pos + y
            if not label[dest]:
                if dest == g:
                    return label[pos]
                label[dest] = label[pos] + 1
                queue.append(dest)
        else:
            while options:
                bit = options.bit_length() - 1
                options ^= 1 << bit
                dest = pos + delta[bit]
                if not label[dest]:
                    if dest == g:
                        return label[pos]
                    label[dest] = label[pos] + 1
                    queue.append(dest)
    return -1


def distance(rows, width):
    # Odd row pitch flips parity on every jump. At least two guard
    # columns prevent horizontal wrap in both directions.
    pitch = (width + 2) | 1
    flat = (b"#" * (pitch - width)).join(rows)
    start, goal = flat.index(83), flat.index(71)
    size = len(flat)
    if size > 1000 and 2 * (vertices := size - flat.count(35)) < size:
        # Most highly blocked boards have an isolated endpoint. Check
        # the four symmetric pairs without having to pad the outer rows.
        offsets = pitch-2, pitch+2, 2*pitch-1, 2*pitch+1
        if vertices * 3 <= size:
            for end in (start, goal):
                for step in offsets:
                    if ((end >= step and flat[end-step] != 35) or
                            (end + step < size and flat[end+step] != 35)):
                        break
                else:
                    return -1
        # A rough average degree of two predicts narrow routes. Count
        # each edge once. Either branch is correct for arbitrary graphs.
        cells = int(flat.translate(OPEN), 2)
        edges = sum((cells & (cells >> d)).bit_count() for d in offsets)
        if vertices * 9 <= edges * 10 <= vertices * 11:
            return corridor(flat, pitch, start, goal, 3 * vertices > size)

    # Orient the search from the endpoint nearer a low bit. Append a
    # guard if necessary so all candidate distances finish on even bits.
    if start > goal:
        start, goal = goal, start
    if start + goal < size:
        flat = flat[::-1]
    else:
        start, goal = size - goal - 1, size - start - 1
    if goal & 1:
        flat += b"#"
        start += 1
        goal += 1
    parity = len(flat) & 1
    black = int(flat[1-parity::2].translate(OPEN), 2)
    white = int(flat[parity::2].translate(OPEN), 2)
    reach = 1 << (start // 2)
    target = 1 << (goal // 2)
    half = pitch // 2
    second = half + 1
    up, down, low, high = pitch-1, pitch+1, half-1, half+2
    jumps = start & 1
    if jumps:
        side = reach | (reach << 1)
        wide = reach | (reach << 2)
        reach = ((side << pitch) | (side >> pitch) |
                 (wide << half) | (wide >> second)) & black

    # Each plane represents exactly the endpoints of walks of one length.
    # Stepping back and forth can extend any positive-length walk by two.
    while not reach & target:
        side = reach | (reach << 1)
        wide = reach | (reach << 2)
        mid = ((side << up) | (side >> down) | (wide << low) | (wide >> high)) & white
        side = mid | (mid << 1)
        wide = mid | (mid << 2)
        nxt = ((side << pitch) | (side >> pitch) |
               (wide << half) | (wide >> second)) & black
        if nxt == reach:
            return -1
        reach = nxt
        jumps += 2
    return jumps


def solve(data):
    lines = data.splitlines()
    answers = []
    i = 1
    for _ in range(int(lines[0])):
        h, w = map(int, lines[i].split())
        i += 1
        answers.append(str(distance(lines[i:i+h], w)))
        i += h
    return "\n".join(answers) + "\n"


if __name__ == "__main__":
    src = os.environ.get("MAKEFUN_INPUT_DIR", "/input")
    dst = os.environ.get("MAKEFUN_OUTPUT_DIR", "/output")
    name = os.listdir(src)[0]
    with open(src + "/" + name, "rb") as f:
        answers = solve(f.read())
    with open(dst + "/" + name[:-3] + ".out", "wb") as f:
        f.write(answers.encode())
