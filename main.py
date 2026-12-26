import os


_digits = bytes(49 if x == 63 else 48 for x in range(256))


def search(component, sep):
    # A state packs the number of mines used in its low byte, then
    # one byte per clue. Each byte holds two guarded nibbles: remaining
    # mines and remaining blanks (each 0..7 since trivial clues are gone).
    initial = guards = 0
    impacts = {}
    unit = 256
    for mask, n in component:
        initial |= (136 + n + 16 * (mask.bit_count() - n)) * unit
        guards |= 136 * unit
        while mask:
            cell = mask & -mask
            mask ^= cell
            impacts[cell] = impacts.get(cell, 0) | unit
        unit <<= 8

    # Cells touching identical clues are exchangeable. Assign the number
    # of mines in each such group, never a particular choice of those mines.
    groups = {}
    for cell, impact in impacts.items():
        groups[impact] = groups.get(impact, 0) | cell
    # Dictionary insertion order follows the first clue touching each group.
    # Equal keys always admit the same continuations. Preserve every witness
    # when merging prefixes, even when the layouts themselves differ.
    states = {initial: 0}
    for impact, group in groups.items():
        size = group.bit_count()
        # Witnesses below sep are possible mines, above are possible blanks.
        # An interior count witnesses both for every cell by symmetry.
        safe = group << sep
        after = {}
        get = after.get
        if size == 1:
            # Binary branch: avoid building a transition table.
            blank, mine = impact << 4, impact - 1
            for state, seen in states.items():
                key = state - blank
                if key & guards == guards:
                    after[key] = get(key, 0) | seen | safe
                key = state - mine
                if key & guards == guards:
                    after[key] = get(key, 0) | seen | group
        else:
            # Subtract n mines and size-n blanks in every touched byte.
            # A cleared guard rejects the transition before any further use.
            steps = [(impact * (16*size - 15*n) - n,
                      (group if n else 0) | (safe if n != size else 0))
                     for n in range(size+1)]
            for state, seen in states.items():
                for delta, add in steps:
                    key = state - delta
                    if key & guards == guards:
                        after[key] = get(key, 0) | seen | add
        states = after
    # Exhausting every group leaves only the total and guard bits.
    return [(k & 255, v) for k, v in states.items()]


def solve(rows, width, total):
    step = width + 1
    cells = b'.'.join(rows)  # One gap per row prevents horizontal wrap.
    sep = len(cells) + step + 1
    unknown = int(cells[::-1].translate(_digits), 2) << (step+1)
    size = unknown.bit_count()
    if total == 0 or total == size:
        return total, size-total
    stencil = 7 | (5 << step) | (7 << (step * 2))
    clues = {}
    fixed = cleared = 0
    for i, x in enumerate(cells):
        if 48 <= x <= 56:
            mask = stencil << i & unknown
            if not mask:
                continue
            if x == 48:
                cleared |= mask
            elif mask.bit_count() == x-48:
                fixed |= mask
            else:
                clues[mask] = x-48
    while clues and (fixed or cleared):
        old = fixed | cleared
        pending = {}
        for mask, need in clues.items():
            need -= (mask & fixed).bit_count()
            mask &= ~(cleared | fixed)
            if not need:
                cleared |= mask
            elif mask.bit_count() == need:
                fixed |= mask
            else:
                pending[mask] = need
        clues = pending
        if old == fixed | cleared:
            break
    total -= fixed.bit_count()
    unknown ^= fixed | cleared
    seen = fixed | (cleared << sep)
    parts = []
    reachable = 1
    while clues:
        border = min(clues, key=int.bit_count)
        n = clues.pop(border)
        component = [(border, n)]
        # Grow a connected component. Prefer few new cells, breaking ties
        # by clue size to avoid branching early on a wide constraint.
        while clues:
            best = 81
            for m in clues:
                if m & border:
                    cost = 9 * (m & ~border).bit_count() + m.bit_count()
                    if cost < best:
                        best, pick = cost, m
            if best == 81:
                break
            border |= pick
            component.append((pick, clues.pop(pick)))
        unknown ^= border
        if len(component) == 1:
            total -= n
            seen |= border | (border << sep)
            continue
        options = search(component, sep)
        if len(options) == 1:
            n, both = options[0]
            total -= n
            seen |= both
            continue
        parts.append((options, reachable))
        after = 0
        for k, _ in options:
            after |= reachable << k
        reachable = after

    # The unobserved pool absorbs any remainder from zero to its size.
    free = unknown.bit_count()
    wanted = (2 << total) - (1 << max(0, total-free))
    valid = wanted & reachable
    if valid != 1 << total:
        seen |= unknown
    if total < free or valid != 1 << (total-free):
        seen |= unknown << sep
    # A component total n is feasible iff some prefix sum can reach a
    # wanted sum by adding n. Pull those sums back to the preceding prefix.
    for options, before in reversed(parts):
        earlier = 0
        for n, witnesses in options:
            match = wanted >> n
            if match & before:
                seen |= witnesses
                earlier |= match
        wanted = earlier
    return size - (seen >> sep).bit_count(), size - (seen & ((1 << sep)-1)).bit_count()


def batch(data):
    lines = iter(data.splitlines())
    answers = []
    for _ in range(int(next(lines))):
        r, c, m = map(int, next(lines).split())
        answers.append('%d %d\n' % solve([next(lines) for _ in range(r)], c, m))
    return ''.join(answers).encode()


if __name__ == '__main__':
    src = os.getenv('MAKEFUN_INPUT_DIR', '/input')
    dst = os.getenv('MAKEFUN_OUTPUT_DIR', '/output')
    if os.path.isdir(src):
        name, = os.listdir(src)
        with open(src + '/' + name, 'rb') as inp:
            result = batch(inp.read())
        with open(dst + '/' + name[:-3] + '.out', 'wb') as out:
            out.write(result)
    else:
        import sys
        sys.stdout.buffer.write(batch(sys.stdin.buffer.read()))
