"""Reproduce the net CPU comparison from the sealed measurement rows."""
import csv
import json
import math
from pathlib import Path
import statistics as s
import sys
from fractions import Fraction

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import stats

OUT = HERE / 'results'
tags = 'BPMRN'
key = json.loads((OUT / 'key.json').read_bytes()) | {'N':'N'}
assert sorted(key.values()) == sorted(tags)
with (OUT / 'heat.csv').open(encoding='utf8',newline='') as f:
    rows = list(csv.DictReader(f))
raw = {(int(r['block']),int(r['round']),key[r['tag']],r['case']):r for r in rows}
assert len(raw) == len(rows) == 4558
for block in (1,2):
    for rnd in range(-2,9):
        for name in stats.cases:
            labels = tags if rnd >= 0 else tags[:-1]
            slots = [int(raw[block,rnd,t,name]['slot']) for t in labels]
            assert sorted(slots) == list(range(len(labels)))
            for t,slot in zip(labels,slots):
                assert slot + int(raw[3-block,rnd,t,name]['slot']) == len(labels)-1
assert min(int(r['free_mib']) for r in rows) >= 1536
tick = math.gcd(*(int(r['cpu_ns']) for r in rows))/1e6
report = dict(rows=len(raw),tick_ms=tick,
              min_mib=min(min(int(r['free_mib']),int(r['after_mib'])) for r in rows))


def sqrt_even(num, den=1):
    floor = math.isqrt(num//den)
    diff = 4*num - den*(2*floor+1)**2
    return floor + int(diff > 0 or (diff == 0 and floor%2 == 1))


def rounded_cpu(samples):
    # Integer microsecond arithmetic from the kit. The same control is
    # subtracted throughout a block. Its median also rounds half-even.
    ys = {t:sorted(round(x*1000) for x in xs) for t,xs in samples.items()}
    ctrl = round(s.median(ys['N']))
    centres, widths = {}, {}
    for tag in tags[:-1]:
        values = [x-ctrl for x in ys[tag]]
        n = len(values)
        h = n-2
        centres[tag] = round(Fraction(sum(values[1:-1]), h))
        values[0],values[-1] = values[1],values[-2]
        spread = n*sum(x*x for x in values)-sum(values)**2
        tq = {5:2919986,8:2015048}[n]
        half = sqrt_even(tq*tq*spread, 10**12*n*h*(h-1))
        widths[tag] = max(round(tick*1000),half)
    lift = max(0,-min(centres.values()))
    return {t:x+lift for t,x in centres.items()},widths,ctrl,lift


def series(names, block, n, col, start=1):
    return {tag:[sum(int(raw[block,r,tag,name][col]) for name in names)/1e6
                 for r in range(start,n+1)] for tag in (tags if start>=0 else tags[:-1])}


def estimate(names, block, n):
    ms = series(names,block,n,'cpu_ns')
    cycles = series(names,block,n,'cycles')
    us, widths, control, lift = rounded_cpu(ms)
    net = {t:x/1000 for t,x in us.items()}
    cyc = {t:stats.trim(cycles[t])-s.median(cycles['N']) for t in tags[:-1]}
    info = dict(net_ms=net,net_mcycles=cyc,round_ms=ms,control_us=control,raise_us=lift)
    for tag in 'PMR':
        delta = (us['B']-us[tag])/1000
        w = sqrt_even(widths['B']**2 + widths[tag]**2)/1000
        info[tag] = dict(delta_ms=delta,interval_ms=[delta-w,delta+w],
                         faster=sum(a<b for a,b in zip(ms[tag],ms['B'])),
                         tied=sum(a==b for a,b in zip(ms[tag],ms['B'])))
        if net['B']:
            info[tag]['gain_pct'] = stats.effect(net[tag],net['B'])
    return info


groups = {k:stats.groups[k] for k in ('all','orig','held','distinct')}
groups['band'] = [k for k,c in stats.cases.items() if c['header'].startswith('3 ')]
groups['torus'] = [k for k,c in stats.cases.items() if c['header'].split()[0] in ('299','300')]
groups['finite'] = [k for k,c in stats.cases.items() if c['header'].split()[0] in ('170','173','380','381')]
for group,names in groups.items():
    report[group] = {}
    for n in (5,8):
        blocks = [estimate(names,b,n) for b in (1,2)]
        net = {t:s.mean(row['net_ms'][t] for row in blocks) for t in tags[:-1]}
        cycles = {t:s.mean(row['net_mcycles'][t] for row in blocks) for t in tags[:-1]}
        gains = {t:stats.effect(net[t],net['B']) for t in tags[1:-1]} if net['B'] else {}
        report[group][n] = dict(net_ms=net,gain_pct=gains,net_mcycles=cycles,blocks=blocks)
        print(group,n,*(f'{t} {x:.3f}' for t,x in net.items()),
              *(f'{t} {x:+.3f}%' for t,x in gains.items()))
        if group=='all':
            for row in blocks:
                print('block',*(f"{t} {row[t]['delta_ms']:+.3f} ms {row[t]['faster']}/{n} "
                                + str([round(y,3) for y in row[t]['interval_ms']]) for t in 'PMR'))
    q = [series(names,b,-1,'wall_ns',-2) for b in (1,2)]
    report[group]['qual_ms'] = {t:s.mean(x for block in q for x in block[t]) for t in tags[:-1]}
report['worst'] = {}
for t in tags:
    vals = [r for r in rows if key[r['tag']] == t]
    p = max(vals,key=lambda r:int(r['wall_ns']))
    report['worst'][t] = dict(case=p['case'],max_wall_ms=int(p['wall_ns'])/1e6,
                              max_rss_mib=max(int(r['peak_bytes']) for r in vals)/2**20)
print(report['worst'])
print('minimum MiB',report['min_mib'])
(OUT / 'summary.json').write_text(json.dumps(report,indent=2)+'\n', encoding='utf8',newline='\n')
