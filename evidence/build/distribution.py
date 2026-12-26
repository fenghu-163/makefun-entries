"""Extra generated workloads with the published board-size histogram."""
from collections import Counter
from pathlib import Path
import runpy

generator = runpy.run_path('verify.py')
sample, oracle, pack, rng, solve = (generator[k] for k in ('sample','oracle','pack','rng','solve'))
seed = 20261227
rng.seed(seed)
print('Seed', seed, flush=True)
counts = Counter()
op_counts = Counter()
boards = Counter()
sizes = [3]*14 + [4]*25 + [5]*54 + [6]*91 + [7]*107 + [8]*243
rng.shuffle(sizes)
for k, amount in enumerate([50,64,42,64,44,47,64,33,62,64],1):
    puzzles, answers = [], []
    for _ in range(amount):
        n = sizes.pop()
        boards[n] += 1
        profile = rng.choice(['mixed']*5+['pairs']*2+['large'])
        while True:
            cages, line = sample(n, profile)
            unique, nodes = oracle(n, cages, line, budget=1000)
            if unique == 1:
                break
            counts['multiple' if unique==2 else 'budget'] += 1
        for op,t,cells in cages:
            op_counts[op] += 1
            counts['repeat'] += len({line[i] for i in cells}) < len(cells)
            counts['size5'] += len(cells)==5
        counts['unique'] += 1
        counts['max_nodes'] = max(counts['max_nodes'], nodes)
        puzzles.append((n,cages))
        answers.append(line)
    inp = pack(puzzles)
    ref = ('\n'.join(answers)+'\n').encode()
    assert solve(inp) == ref
    for d, suffix, content in (('input','in',inp), ('reference','out',ref)):
        base = Path('extra',d)
        base.mkdir(exist_ok=True,parents=True)
        (base/f'synthetic{k:02}.{suffix}').write_bytes(content)
    print('synthetic', k, amount, 'OK', flush=True)
assert not sizes
print('board sizes',dict(boards),'operations',dict(op_counts),'checks',dict(counts))
