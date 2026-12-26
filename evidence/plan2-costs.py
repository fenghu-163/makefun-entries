"""Only recompute the historical CPU budget. No solver import or timing."""
import csv
import hashlib
import json
from pathlib import Path
from statistics import mean, median
import sys

root = (Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1])
ev = root / 'evidence'
assert __debug__
pins = {
    'cold.csv': 'e870c0a319c46db0a1a39ab8999c09f7328881323c999767a63398d1d58e3928',
    'warm.csv': '93d875369b727eeb4f6ea5f011474925131661f66d5571c57d7f9c1ebeb10b95',
    'checks.json': 'e99f828472ab852c812c30540a0d5ef09054a0a21add70e96692ff4abe05a48d',
    'stats.json': '987141cb57c895827044356da716d8372c4cee86d52d8991411b943ce6edf7c5',
}
for file, sha in pins.items():
    assert hashlib.sha256((ev / file).read_bytes()).hexdigest() == sha, file
checks = json.loads((ev / 'checks.json').read_bytes())
for file, sha in checks['hashes'].items():
    assert hashlib.sha256((root / 'blind' / file).read_bytes()).hexdigest() == sha, file
stats = json.loads((ev / 'stats.json').read_bytes())
cases = checks['cases']
orig = [k for k, v in cases.items() if v['group'] == 'orig']
unique = [k for k, v in cases.items() if v['first'] == k]
assert [len(cases), len(orig), len(unique)] == [43, 10, 37]

# Fixed retrospective strata. Their members are never solver dispatch rules.
strata = dict(fixed_medium=[], torus_medium=[], fixed_long=[], torus_small=[],
              fixed_short=[], band=[], sparse=[])
for k, v in cases.items():
    h, w, g, wrap = map(int, v['header'].split())
    if h * w >= 250000 and min(h, w) >= 64 and v['live'] <= 1600:
        family = 'sparse'
    elif h == 3 and wrap:
        family = 'band'
    elif g > 1500:
        family = 'torus_small' if wrap else 'fixed_long'
    elif g < 100:
        assert not wrap
        family = 'fixed_short'
    else:
        family = 'torus_medium' if wrap else 'fixed_medium'
    strata[family].append(k)
assert list(map(len, strata.values())) == [5, 5, 5, 5, 3, 5, 15]
hot = strata['fixed_medium'] + strata['torus_medium'] + strata['fixed_long']
groups = dict(all=list(cases), orig=orig, held=list(cases)[10:], distinct=unique,
              heavy3=[k for k in hot if k in orig], heavy15=hot,
              fixed10=strata['fixed_medium'] + strata['fixed_long'],
              dense23=hot + strata['torus_small'] + strata['fixed_short'], **strata)
assert orig == list(cases)[:10]
assert groups['heavy3'] == ['soup381', 'soup299', 'soup173']


def aggregate(mode):
    blocks = [1, 2] if mode == 'cold' else [1]
    data = {}
    with (ev / (mode + '.csv')).open(encoding='utf8', newline='') as f:
        for r in csv.DictReader(f):
            key = (int(r['block']), int(r['round']), r['tag'], r['case'])
            assert key not in data
            assert int(r['reps']) == (1 if mode == 'cold' else 4)
            data[key] = int(r['cpu_ns']) / int(r['reps']) / 1e6
    assert len(data) == stats[mode]['rows']
    for b in blocks:
        for n in [5, 8]:
            results = {}
            for name, keys in groups.items():
                totals = {t: [sum(data[b, i, t, k] for k in keys) for i in range(1, n + 1)]
                          for t in 'ABN'}
                cost = {t: mean(sorted(totals[t])[1:-1]) - median(totals['N']) for t in 'AB'}
                results[name] = cost
                if name in stats[mode]['table']:
                    row = stats[mode]['table'][name][str(n)]['blocks'][b - 1]
                    assert row['raw_ms'] == totals
                    assert all(abs(cost[t] - row[t]) < 1e-9 for t in 'AB')
            yield b, n, results


print('Historical net CPU in ms. Savings in percent. Separate trimming, nonadditive groups.')
for key, members in strata.items():
    print(key, *members)
for mode in ['cold', 'warm']:
    tables = list(aggregate(mode))
    print('\nMode block rounds   all_B   all_A    A%    3%_B   B-A    A_gap_ms   torus5_A  extra_%_on_torus5_A')
    for b, n, table in tables:
        B, A = [table['all'][t] for t in 'BA']
        gap = A - .97 * B
        torus = table['torus_medium']['A']
        print(mode, b, n, *(f'{x:.3f}' for x in
                            [B, A, 100*(B-A)/B, .03*B, B-A, gap, torus, 100*gap/torus]))
    avg = {k: {t: mean(row[k][t] for _, n, row in tables if n == 8) for t in 'AB'}
           for k in groups}
    B, A = [avg['all'][t] for t in 'BA']
    print('Group slots B_ms A_ms B_share_of_all_% A_gain_% local_%_needed_to_save_3%_of_all_B')
    for k, keys in groups.items():
        u, v = [avg[k][t] for t in 'BA']
        print(k, len(keys), *(f'{x:.3f}' for x in [u, v, 100*u/B, 100*(u-v)/u, 3*B/u]))
    print('heavy3 B / orig B, %', round(100*avg['heavy3']['B']/avg['orig']['B'], 3))
    print('Illustrative only. Torus5 local % | full % if starting from B | full % if starting from A')
    for pct in (0, 3, 5, 7, 9, 12):
        print(pct, f"{pct * avg['torus_medium']['B'] / B:.3f}",
              f"{(100 * (B - A) + pct * avg['torus_medium']['A']) / B:.3f}")
    if mode == 'cold':
        print('Sensitivity only: subtract fixed ms from each A round, hold dispersion constant.')
        print('block 8-round_B-minus-A_by_pair_ms  floor_ms_for_6_wins  floor_ms_for_positive_lower_bound')
        for b, n, row in tables:
            if n != 8:
                continue
            ref = stats['cold']['table']['all']['8']['blocks'][b - 1]
            raw = ref['raw_ms']
            diff = [v-u for u, v in zip(raw['A'], raw['B'])]
            lower = ref['interval_B_minus_A_ms'][0]
            print(b, diff, f'{-sorted(diff, reverse=True)[5]:.3f}', f'{-lower:.3f}')
            print('  local_%  offset_ms  gain5_%  gain8_%  wins8  lower8_ms')
            for pct in (0, 5, 7, 9):
                offset = row['torus_medium']['A'] * pct / 100
                gains = [100*(z['all']['B']-z['all']['A']+offset)/z['all']['B']
                         for j, _, z in tables if j == b]
                print(' ', pct, *(f'{x:.3f}' for x in [offset, *gains]),
                      sum(d+offset > 0 for d in diff), f'{lower+offset:.3f}')
