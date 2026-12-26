"""Recompute the reported measurements from the anonymous CSVs."""
import csv
from statistics import mean, median
import sys
from check import DATA, DEEP, FRESH, PROXY, PUBLIC


def load(key):
    with (DATA / (key + '.csv')).open() as f:
        data = list(csv.DictReader(f))
    files = {'public': PUBLIC, 'proxy': PROXY, 'fresh': FRESH, 'deep': DEEP}[key.split('-')[0]]
    assert len(data) == 30*len(files)
    idx = {}
    for row in data:
        case, mode, who = row['case'], row['mode'], row['candidate']
        ix = case, mode, who, int(row['round'])
        assert ix not in idx and case in files
        idx[ix] = row
    return idx


def trimmed(values):
    assert len(values) == 5
    return mean(sorted(values)[1:4])


def analyze(key, cases, mode, clock):
    idx = load(key)
    net = {v: [] for v in 'AB'}
    wins = [0, 0, 0]
    worst = [0, 0]
    for case in cases:
        def samples(who):
            rows = [idx[case, mode, who, j] for j in range(6)]
            return [int(row[clock])/int(row['loops'])/1000 for row in rows]
        null = median(samples('N')[1:]) if mode == 'cold' and clock == 'cpu_ns' else 0
        a, b = samples('A'), samples('B')
        for i, (who, times) in enumerate(zip('AB', (a, b))):
            net[who].append(trimmed(times[1:]) - null)
            worst[i] = max(worst[i], max(times))
        for x, y in zip(a[1:], b[1:]):
            wins[0 if x < y else 1 if y < x else 2] += 1
    a, b = (sum(net[v]) for v in 'AB')
    return (f'{a:.3f}', f'{b:.3f}', f'{100*(1-a/b):.3f}' if b else 'na',
            f'{100*(1-b/a):.3f}' if a else 'na', *wins,
            sum(x < y for x, y in zip(net['A'], net['B'])), *[f'{x:.3f}' for x in worst])


if __name__ == '__main__':
    jobs = [('public-1', 'all-public', PUBLIC), ('public-2', 'all-public', PUBLIC),
            ('public-1', 'practice', PUBLIC[2:]), ('public-2', 'practice', PUBLIC[2:]),
            ('proxy-1', 'seed2', PROXY[:10]), ('proxy-1', 'seed3', PROXY[10:]),
            ('fresh-1', 'fresh', FRESH), ('fresh-2', 'fresh', FRESH),
            ('deep-1', 'deep', DEEP), ('deep-2', 'deep', DEEP)]
    table = csv.writer(sys.stdout, lineterminator='\n')
    table.writerow('heat subset mode clock A_us B_us A_saving_pct B_saving_pct A_wins B_wins ties A_cases A_max_us B_max_us'.split())
    for key, subset, files in jobs:
        if len(sys.argv) > 1 and key not in sys.argv[1:]:
            continue
        for mode, field in [('warm', 'cpu_ns'), ('cold', 'cpu_ns'), ('cold', 'wall_ns')]:
            table.writerow((key, subset, mode, field[:-3], *analyze(key, files, mode, field)))
