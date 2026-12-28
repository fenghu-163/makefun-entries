"""Independent analysis of this review's cold processes (no builder timing inputs)."""
import csv
import json
import math
import sys
from fractions import Fraction
from pathlib import Path
from statistics import mean, median

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here))
from race import order

out = here / 'results'
cases = json.loads((here.parent / 'evidence/checks.json').read_bytes())['cases']
with (out / 'race.csv').open(encoding='utf8', newline='') as f:
    rows = list(csv.DictReader(f))
assert len(rows) == 4558
raw = {}
for row, spec in zip(rows, order(cases), strict=True):
    assert tuple(row[k] for k in ('block', 'round', 'slot', 'tag', 'case')) == tuple(map(str,spec))
    b,r,_,tag,name = spec
    raw[b,r,tag,name] = {k:int(row[k]) for k in ('cpu_ns','cycles','wall_ns','before','after','peak_bytes')}
assert len(raw) == len(rows) and min(x['before'] for x in raw.values()) >= 1536
tick = math.gcd(*(d['cpu_ns'] for d in raw.values())) // 1000
tags = 'BPMR'


def trimmed(x):
    return round(Fraction(sum(sorted(x)[1:-1]), len(x)-2))


def half_width(x):
    n = len(x)
    h = n - 2
    w = sorted(x)
    w[0], w[-1] = w[1], w[-2]
    ss = n*sum(v*v for v in w) - sum(w)**2
    df_factor = {5:2.919986, 8:2.015048}[n]
    return max(tick, round(df_factor * math.sqrt(ss / (n*h*(h-1)))))


def compare(names, n, b):
    def totals(k,t):
        return [sum(raw[b,r,t,c][k] for c in names) for r in range(1,n+1)]
    cpu = {t:[round(a/1000) for a in totals('cpu_ns',t)] for t in tags+'N'}
    wall = {t:[round(a/1000) for a in totals('wall_ns',t)] for t in tags+'N'}
    null = round(median(cpu['N']))
    gap = round(median(a-z for a,z in zip(wall['N'],cpu['N'])))
    ratios = {t:median(max(0,a-gap)/z for a,z in zip(wall[t],cpu[t]) if z) for t in tags}
    centers = {t:trimmed([a-null for a in cpu[t]]) for t in tags}
    lift = max(0,-min(centers.values()))
    net = {t:centers[t]+lift for t in tags}
    width = {t:half_width(cpu[t]) for t in tags}
    intervals = {}
    for t in 'BPM':
        d = net[t]-net['R']
        hw = round(math.hypot(width[t],width['R']))
        intervals[t+'-R'] = [d-hw,d+hw]
    cyc = {t:trimmed(totals('cycles',t))-median(totals('cycles','N')) for t in tags}
    return dict(net_us=net,median_null_us=null,lift_us=lift,intervals_us=intervals,
                rounds_us=cpu,wall_cpu=ratios,net_cycles=cyc,
                R_beats_B=sum(a<z for a,z in zip(cpu['R'],cpu['B'])))


names = list(cases)
distinct = {}
for name in names:
    distinct.setdefault(cases[name]['sha'],name)
assert len(distinct) == 37
band = [k for k in names if cases[k]['header'].startswith('3 ')]
groups = dict(all=names,first10=names[:10],held=names[10:],unique=list(distinct.values()),
              band=band,other=[k for k in names if k not in band],
              sparse=[k for k in names if cases[k]['live'] < 1600 and int(cases[k]['header'].split()[0])>64])
report = dict(rows=len(rows),tick_us=tick,min_sample_mib=min(min(v['before'],v['after']) for v in raw.values()))
for g,keys in groups.items():
    report[g] = {}
    for n in (5,8):
        blocks = [compare(keys,n,b) for b in [1,2]]
        net = {t:mean(row['net_us'][t] for row in blocks) for t in tags}
        cyc = {t:mean(row['net_cycles'][t] for row in blocks) for t in tags}
        gains = {t:100*(1-net['R']/net[t]) for t in 'BPM' if net[t]}
        report[g][n] = dict(cases=len(keys),net_us=net,cycles=cyc,R_gain_pct=gains,blocks=blocks)
        print(g,n,net,{t:round(x,3) for t,x in gains.items()})
        if g=='all':
            for block in blocks:
                print(block['net_us'],block['intervals_us'],block['wall_cpu'])

report['caps'] = {}
for t in tags+'N':
    d = {k:v for k,v in raw.items() if k[2] == t}
    k = max(d,key=lambda j:d[j]['wall_ns'])
    report['caps'][t] = dict(slowest=k,wall_ms=d[k]['wall_ns']/1e6,
                            peak_mib=max(v['peak_bytes'] for v in d.values())/2**20)
print(report['caps'])
with (out / 'files.csv').open('w', encoding='utf8', newline='') as f:
    writer = csv.writer(f,lineterminator='\n')
    writer.writerow(['case','header','B_minus_R_ms','B_minus_R_Mcycles','B_wall_ms','R_wall_ms'])
    for name in names:
        def avg(t,col):
            return mean(raw[b,r,t,name][col] for b in (1,2) for r in range(1,9))/1e6
        writer.writerow([name,cases[name]['header'],*(round(avg('B',k)-avg('R',k),5) for k in ('cpu_ns','cycles')),
                         round(avg('B','wall_ns'),5),round(avg('R','wall_ns'),5)])
(out / 'readout.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf8',newline='\n')
