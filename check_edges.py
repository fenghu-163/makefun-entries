"""Independent small-state tests. No timing or external inputs except the public files."""
from heapq import heappop, heappush
from itertools import combinations, permutations
import random

from hashlib import sha256

import audit
from audit import HERE, OUT, PINS, ram, save
from bench import prepare, read_batch


def tables(module, k):
    steps, goal, first, piece, lines, masks = module['grids'][k]
    weights = [0] + [1 if t%2 else 1_000 for t in range(1, k*k)]
    cache = {}
    count = 0
    for line, mask in zip(lines, masks):
        homes = [i+1 for i in line if i+1 < k*k]
        for size in range(len(homes)+1):
            for order in permutations(homes, size):
                # Independent enumeration of every admissible retained subsequence.
                total = sum(weights[t] for t in order)
                best = max(sum(weights[t] for t in seq)
                           for m in range(size+1) for seq in combinations(order, m)
                           if list(seq) == sorted(seq))
                for positions in combinations(line, size):
                    bits = sum(piece[i][t] & mask for i,t in zip(positions, order))
                    assert module['cover'](bits, lines, weights, cache) == total-best
                    count += 1
    return count


def near_goal(k):
    weights = [0] + [1 + (7*t % 13) for t in range(1, k*k)]
    goal = tuple(range(1, k*k)) + (0,)
    queue = [(0, goal)]
    seen = set()
    # Reverse uniform-cost search provides exact distances for settled boards.
    while len(seen) < 180:
        cost, board = heappop(queue)
        if board in seen:
            continue
        seen.add(board)
        yield k, list(board), weights, cost
        yield k, list(board), [x * 10**18 for x in weights], cost * 10**18
        other = list(board)
        i, j = other.index(1), other.index(2)
        other[i], other[j] = other[j], other[i]
        yield k, other, weights, -1
        z = board.index(0)
        for j, t in enumerate(board):
            if abs(j%k-z%k) + abs(j//k-z//k) == 1:
                nxt = list(board)
                nxt[j], nxt[z] = 0, t
                heappush(queue, (cost+weights[t], tuple(nxt)))


def main():
    start = ram()
    print('available MiB', start, flush=True)
    assert start >= 1024
    oracle, paths = prepare()
    tests = [row for key, answers in oracle.items() if key.startswith('public_')
             for row in read_batch(key, answers)]
    extra = [row for k in (3, 4) for row in near_goal(k)]
    prompt = (HERE / 'REVIEW.md').read_text(encoding='utf-8').split('## 复核边界')[0]
    blind = HERE / 'blind'
    blind.mkdir(exist_ok=True)
    (blind / 'PROMPT.md').write_bytes((prompt.rstrip() + '\n').encode())
    mapping = {}
    checks = {}
    for name, label in zip(PINS, random.Random(31).sample(list('VWX'), 3)):
        assert ram() >= 1024
        mod = dict(__name__='audit')
        src = (paths[name] / 'main.py').read_bytes()
        (blind / (label+'.py')).write_bytes(src)
        mapping[label] = dict(name=name, commit=PINS[name], bytes=len(src), sha256=sha256(src).hexdigest())
        exec(compile(src, label+'.py', 'exec'), mod)
        if 'cover' in mod:
            checks['line_patterns'] = {k: tables(mod, k) for k in (3,4)}
        for k, b, w, answer in tests+extra:
            assert mod['solve'](k, b, w) == answer, (label, k, b, w, answer)
        checks[label] = dict(public=len(tests), dijkstra_and_twins=len(extra))
    checks.update(available_start=start, available_end=ram(), minimum=audit.low)
    print(checks)
    save(OUT / 'identity.json', mapping)
    save(OUT / 'checks.json', checks)


if __name__ == '__main__':
    main()
