"""Recompute all summaries using the committed JSON without running a candidate."""
from pathlib import Path
import json
import random
import sys
from statistics import mean, median

here = Path(__file__).resolve().parent
blind = here.parent / 'blind'
root = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else here


def load(f):
    return json.loads(f.read_bytes())


def pair(a, b):
    return dict(A=a, B=b, B_minus_A_ms=b-a, gain_pct=(1-b/a)*100 if a > 0 and b >= 0 else None)


def av(rows):
    return pair(*(mean(r[t] for r in rows) for t in 'AB'))


def totals(r, names, tag, idx):
    return sum(r[tag][k][idx] for k in names)


def heat(rounds, names, n):
    measured = rounds[1:n+1]
    assert len(measured) == n
    control = median(totals(r, names, 'null', 0) for r in measured)
    net = {tag: [totals(r, names, tag, 0) - control for r in measured] for tag in 'AB'}
    return dict(**pair(*(mean(sorted(net[t])[1:-1]) for t in 'AB')), control=control, runs=net)


def heats(all_rounds, names, n):
    batch = [heat(rounds, names, n) for rounds in all_rounds]
    return dict(**av(batch), first=av(batch[:4]), second=av(batch[4:]),
                B_faster=sum(r['B'] < r['A'] for r in batch),
                B_gain_above_3=sum(r['gain_pct'] is not None and r['gain_pct'] > 3 for r in batch),
                batches=batch)


def hot_result(names, idx=0):
    control = median(sum(f[k]['null'][idx] for k in names)/reps for f in hot['pairs'])
    rows = [pair(*((sum(f[k][t][idx] for k in names)/reps - control) for t in 'AB')) for f in hot['pairs']]
    return dict(**av(rows), first=av(rows[:6]), second=av(rows[6:]),
                B_faster=sum(row['B'] < row['A'] for row in rows), pairs=rows, control=control)


def walls(names):
    return pair(*(mean(sum(r[t]['runs'][k][1] for k in names) for r in grade) for t in 'AB'))


def diagnostic_ci(rows):
    # Paired resampling of independent-sized blocks, for local sensitivity only.
    rng = random.Random(271226)
    n = len(rows)
    samples = []
    for _ in range(10000):
        sample = rng.choices(rows, k=n)
        a, b = (sum(x[t] for x in sample) for t in 'AB')
        if min(a,b) > 0:
            samples.append(100*(1-b/a))
    samples.sort()
    if len(samples) < 9500:
        return None
    return [samples[int(i*len(samples))] for i in (.025, .975)]


def suite(names):
    w = hot_result(names)
    m = heats(raw, names, 5)
    c = heats(raw, names, 8)
    for res, key in [(w, 'pairs'), (m, 'batches'), (c, 'batches')]:
        res['diagnostic_bootstrap_95'] = diagnostic_ci(res[key])
    return dict(files=names, boards=sum(int(cases[k].splitlines()[0]) for k in names),
                hot=w, hot_wall=hot_result(names, 1), cold_main=m, cold_all=c, grade_wall=walls(names))


def file_result(k):
    data = {}
    for tag in ('A','B','null'):
        counted = [r[tag][k] for rr in raw for r in rr[1:]]
        all_runs = [r[tag][k] for rr in raw for r in rr]
        if tag != 'null':
            all_runs.extend(r[tag]['runs'][k] for r in grade)
        data[tag] = dict(mean_cpu_ms=mean(x[0] for x in counted), zero_cpu=sum(x[0]==0 for x in counted),
                         median_wall_ms=median(x[1] for x in counted), max_wall_ms=max(x[1] for x in all_runs),
                         peak_bytes=max(x[2] for x in all_runs))
    # Descriptive per-file means can be negative after a shared control. Never trim per file for ranking.
    control = data['null']['mean_cpu_ms']
    cpu = pair(*(data[t]['mean_cpu_ms'] - control for t in 'AB'))
    return dict(hot=av([hot_result([k])]), hot_wall=av([hot_result([k], 1)]), cold_mean=cpu,
                cold_wall=pair(*(data[t]['median_wall_ms'] for t in 'AB')), measured=data)


def archive():
    orig = [load(blind / f'cold{i}.json') for i in range(9)]
    orig_warm = load(blind / 'finalwarm.json')
    assert orig_warm['hashes'] == hot['meta']['sources'] == next(iter(orig))['hashes']
    assert set(orig_warm['warm']['A']) == set(screen)
    for obj in orig:
        assert obj['hashes'] == orig_warm['hashes']
        assert all(set(r[t]) == set(cold10) for r in obj['rounds'] for t in ('A','B','null'))
    return dict(supplied_hot_gross=av(orig_warm['cpu']), supplied_cold_pilot=heat(orig[0]['rounds'], cold10, 8),
                supplied_cold=heats([obj['rounds'] for obj in orig[1:]], cold10, 5))


if __name__ == '__main__':
    cases = load(blind / 'cases.json')
    hot = load(root / 'hot.json')
    reps = hot['reps']
    raw = [load(root / f'heat{i}.json')['rounds'] for i in range(1,9)]
    grade = load(root / 'grades.json')['rounds']
    assert len(hot['pairs']) == 12 and reps == 16 and len(grade) == 2
    for rr in raw:
        assert len(rr) == 9
        for r in rr:
            assert sorted(r) == ['A', 'B', 'null']
            for tag in r:
                assert set(r[tag]) == set(cases)
                assert all(len(v) == 4 and min(v) >= 0 and v[1] < 2000 and v[2] > 0 and v[3] >= 1536
                           for v in r[tag].values())
    cold10 = 'p1-practice blocked long tree open thin unreachable density mixed short'.split()
    locked = sorted(k[:-3] for k in load(blind / 'locked.json') if k.endswith('.in'))
    public = ['ex1-brief', 'ex2-edges', 'p1-practice']
    screen = sorted(set(locked) - {'density', 'mixed', 'short'})
    groups = dict(primary10=cold10, screen12=screen, locked15=locked, public3=public,
                  synthetic12=sorted(set(locked)-set(public)), extras8=sorted(set(cases)-set(locked)), all23=sorted(cases))
    suites = {key: suite(files) for key, files in groups.items()}
    files = {k:file_result(k) for k in sorted(cases)}
    sensitivity = {k:suite([f for f in cold10 if f!=k]) for k in cold10}
    report = dict(suites=suites, files=files, archive=archive(),
                  exploratory_leave_one_out={k:{m:{x:v[m][x] for x in ('A','B','gain_pct')}
                    for m in ('hot','hot_wall','cold_main','cold_all')} for k,v in sensitivity.items()})
    (root/'analysis.json').write_text(json.dumps(report, indent=1)+'\n', encoding='ascii', newline='\n')
    lines = ['# Per-file checks', '',
             'All values are milliseconds except board counts and peak working sets (MiB). Each pair lists A / B. '
             'The signed change is B minus A in ms, so positive deltas are regressions for B. '
             'Hot CPU is mean block CPU per call less the median empty loop per call. '
             'Cold CPU is the untrimmed mean per file over all 64 counted rounds less the same-file mean control. '
             'These per-file diagnostics do not add to the trimmed suite result. '
             'Cold wall shows the counted median. Max wall and peak include uncounted rounds and both separate grade runs. '
             'Tiny CPU differences and zeros are expected with a 15.625 ms tick.', '',
             '| File | Boards | Hot CPU | Δ hot | Hot wall | Cold CPU | Δ cold | Cold wall | Max wall | Peak MiB |',
             '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|']
    for k,v in files.items():
        def fmt(mode):
            return ' / '.join(f'{v[mode][t]:.3f}' for t in 'AB')
        def maxima(field, divisor):
            return ' / '.join(f'{v["measured"][t][field]/divisor:.2f}' for t in 'AB')
        lines.append(f'| {k} | {cases[k].splitlines()[0]} | {fmt("hot")} | {v["hot"]["B_minus_A_ms"]:+.3f} | '
                     f'{fmt("hot_wall")} | {fmt("cold_mean")} | {v["cold_mean"]["B_minus_A_ms"]:+.3f} | '
                     f'{fmt("cold_wall")} | {maxima("max_wall_ms",1)} | {maxima("peak_bytes",1048576)} |')
    lines.extend(['', '## Primary ten-file heats', '',
             'CPU is trimmed mean after pooled null subtraction. Gains use 100 × (1 − B/A). Positive gains favor B.', '',
             '| Heat | Five rounds A / B | B gain | Eight rounds A / B | B gain |',
             '|---|---:|---:|---:|---:|'])
    primary = suites['primary10']
    for i,(m,c) in enumerate(zip(primary['cold_main']['batches'], primary['cold_all']['batches']),1):
        lines.append(f'| {i} | {m["A"]:.2f} / {m["B"]:.2f} | {m["gain_pct"]:+.2f}% | '
                     f'{c["A"]:.2f} / {c["B"]:.2f} | {c["gain_pct"]:+.2f}% |')
    lines.extend(['', '## Sensitivity to one omitted file', '',
                  'Exploratory only. Every row drops exactly one file from the same primary ten on both programs. '
                  'The decision uses the complete sets.', '',
                  '| Omitted file | Hot CPU gain | Hot wall gain | Cold five CPU gain | Cold eight CPU gain |',
                  '|---|---:|---:|---:|---:|'])
    for k, values in report['exploratory_leave_one_out'].items():
        lines.append('| '+k+' | '+' | '.join(f'{r["gain_pct"]:+.2f}%' for r in values.values())+' |')
    (root/'FILES.md').write_text('\n'.join(lines)+'\n', encoding='utf-8', newline='\n')
    for name, s in suites.items():
        print(name, s['boards'])
        for mode in ('hot','hot_wall','cold_main','cold_all','grade_wall'):
            v = s[mode]
            print(' ', mode, *(round(v[k], 4) if v[k] is not None else 'n/a' for k in ('A','B','gain_pct')),
                  'halves', *[round(v[k]['gain_pct'], 2) if v.get(k,{}).get('gain_pct') is not None else '-' for k in ('first','second')],
                  'B wins', v.get('B_faster','-'), '95%', v.get('diagnostic_bootstrap_95'))
