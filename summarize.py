"""Paired summaries. Core timing rows remain intact in evidence/."""
import csv
from collections import defaultdict
from itertools import product
import json
from pathlib import Path
from statistics import mean, median

OUT = Path(__file__).resolve().parent/'evidence'
answers = json.loads((OUT/'oracle.json').read_bytes())
groups = {
    'prior29': list(answers)[:29],
    'holdout10': list(answers)[29:],
    'all39': list(answers),
    'public': [k for k in answers if k.startswith('public_')],
    'prior_heavy': [k for k in answers if 'heavy' in k],
    'prior_other': [k for k in list(answers)[:29] if 'heavy' not in k],
    'prior_new': [k for k in answers if k.startswith('new_')],
    'holdout_3': list(answers)[29:32],
    'holdout_mix': list(answers)[32:35],
    'holdout_4': list(answers)[35:],
}
assert [len(v) for v in groups.values()] == [29,10,39,2,6,23,5,3,3,4]
scales = dict(cpu100ns=1e4, cycles=1e6, wallns=1e6)
report = {}


def summary(series):
    b,w = series['B'],series['W']
    diff = [x-y for x,y in zip(b,w)]
    obs = sum(diff)
    # Paired sign-flip test of heat-level savings. Descriptive, not the grader.
    count = sum(sum(d*s for d,s in zip(diff,signs)) >= obs-1e-8
                for signs in product((-1,1),repeat=len(diff)))
    return dict(series=series,B=mean(b),W=mean(w),W_wins=sum(d>0 for d in diff),
                p_for_W=count/2**len(diff),saved_pct=100*(1-mean(w)/mean(b)) if mean(b)>0 else None)


def trimmed(seq):
    assert len(seq)==5
    return mean(sorted(seq)[1:-1])


for mode in ('warm','cold'):
    file = OUT/(mode+'.csv')
    if not file.exists():
        continue
    rows = list(csv.DictReader(file.open()))
    warm = mode == 'warm'
    assert len(rows) == 39*(18 if warm else 112)
    assert len({(r.get('block'),r['round'],r['who'],r['file']) for r in rows}) == len(rows)
    report[mode] = {}
    for group, keys in groups.items():
        sample = [r for r in rows if r['file'] in keys]
        out = report[mode][group] = dict(files=len(keys),puzzles=sum(len(answers[k]['answers']) for k in keys))
        if not warm:
            for who in 'BW':
                who_rows = [r for r in sample if r['who']==who]
                out[who] = dict(peak=max(int(r['peakbytes']) for r in who_rows),
                                max_ms=max(int(r['wallns']) for r in who_rows)/1e6,
                                qualify_ms=sum(int(r['wallns']) for r in who_rows if r['block']=='0')/2e6)
        for field, scale in scales.items():
            sums = defaultdict(int)
            for x in sample:
                sums[int(x.get('block',0)),int(x['round']),x['who']] += int(x[field])
            values = {who:[] for who in 'BW'}
            if warm:
                for who in 'BW':
                    values[who] = [sums[0,r,who]/scale for r in range(1,9)]
            else:
                controls = []
                for block in range(1,7):
                    runs = {who:[sums[block,r,who] for r in range(1,6)] for who in 'BWN'}
                    null = median(runs['N'])
                    # Match the uniform lift if a reading would be negative.
                    deduction = min(null,min(runs['B']+runs['W']))
                    controls.append([null/scale,deduction/scale])
                    for who in 'BW':
                        values[who].append((trimmed(runs[who])-deduction)/scale)
                out[field+'_controls'] = controls
            out[field] = summary(values)
        print(mode,group,*(f"{x} B {out[x]['B']:.4f} W {out[x]['W']:.4f} wins {out[x]['W_wins']}" for x in scales))
(OUT/'summary.json').write_bytes((json.dumps(report,indent=2)+'\n').encode())
