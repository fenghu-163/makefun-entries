"""Compute only from raw observations. All CPU and interval statistics in microseconds."""
import json
import math
import statistics as s
from pathlib import Path

D = Path(__file__).resolve().parent/'data'


def load(stem):
    return [json.loads(line) for line in (D/(stem+'.jsonl')).read_bytes().splitlines()]


def interval(values,tick=15625):
    # kit's grader/scrape/score.ts and grader/code-heat.ts for equal-sized arms
    n = len(values)
    interior = sorted(values)[1:-1]
    winsor = [interior[0],*interior,interior[-1]]
    spread = n*sum(x*x for x in winsor)-sum(winsor)**2
    t = {5:2_919_986,6:2_353_363}[n]
    width = round(math.sqrt(t*t*spread/(10**12*n*(n-2)*(n-3))))
    return round(s.mean(interior)),max(tick,width)


def heat(rounds):
    arms = sorted(set(rounds[0])-{'null'})
    def totals(a,j):
        return [sum(x[j] for x in r[a]) for r in rounds]
    ctrl = round(s.median(totals('null',0)))
    cycles = s.median(totals('null',2))
    gap = s.median(w/1e3-u for w,u in zip(totals('null',1),totals('null',0)))
    stats = {}
    for a in arms:
        cpu = totals(a,0)
        assert min(cpu)>0
        centre,half = interval([u-ctrl for u in cpu])
        stats[a] = dict(cpu=centre,half=half,wall_ms=s.mean(sorted(totals(a,1))[1:-1])/1e6,
                        cycles_m=(s.mean(sorted(totals(a,2))[1:-1])-cycles)/1e6,
                        ratio=s.median((w/1e3-gap)/u for w,u in zip(totals(a,1),cpu)))
    lift = max(0,-min(v['cpu'] for v in stats.values()))
    for v in stats.values():
        v['cpu'] += lift
    for a,v in stats.items():
        d = v['cpu']-stats['base']['cpu']
        h = round(math.hypot(v['half'],stats['base']['half']))
        v.update(diff=d,paired_half=h,sign=int(d>h)-int(d< -h))
    return dict(control=ctrl,lift=lift,stats=stats)


def summarize(raw):
    assert len(raw)%7==0
    blocks = len(raw)//7
    assert [(b,r) for b,r,_ in raw] == [(b,r) for b in range(blocks) for r in range(7)]
    all_stats = {}
    for nr in (5,6):
        agg = [heat([row for _,_,row in raw[b*7+1:b*7+1+nr]]) for b in range(blocks)]
        table = {}
        for a in agg[0]['stats']:
            entries = [h['stats'][a] for h in agg]
            row = {k:round(s.mean(v[k] for v in entries),4) for k in ('cpu','diff','wall_ms','cycles_m','ratio')}
            row['diff_range'] = [min(v['diff'] for v in entries),max(v['diff'] for v in entries)]
            row['faster_tie_slower'] = [sum(v['sign']==sign for v in entries) for sign in (-1,0,1)]
            row['raw_wins'] = sum(v['diff']<0 for v in entries)
            table[a] = row
        all_stats[nr] = dict(summary=table,heats=agg)
    return all_stats


if __name__=='__main__':
    labels = [x[1] for x in load('identity')]
    assert sorted(labels)==sorted(x['arm'] for x in load('public'))
    exact = load('exact')
    assert len(exact)==60
    assert [sum(n for r,name,n,_ in exact if r==i) for i in (1,2)]==[1124]*2
    assert [sum(n for _,_,n,*_ in load(k)) for k in ('permute','new')]==[708,1124]
    raw = load('heat')
    assert len(raw)==49 and len(labels)==6
    assert all(sorted(v)==sorted(labels+['null']) and all(len(x)==10 for x in v.values()) for _,_,v in raw)
    assert all(sorted(list(raw[b*7+r][2])[pos] for b in range(7))==sorted(labels+['null'])
               for r in range(7) for pos in range(7))
    checks = {}
    for a in labels+['null']:
        runs = [x for _,_,v in raw for x in v[a]]
        assert all(x[0]%15625==0 for x in runs)
        batch = [v[a] for _,_,_,v in exact] if a!='null' else []
        vals = batch+runs
        assert all(0<x[1]<1.3e9 and x[2]>0 and x[3]>0 and x[4]>=1536 for x in vals)
        checks[a] = dict(cold=len(vals),max_ms=max(x[1] for x in vals)/1e6,peak_bytes=max(x[3] for x in vals),
                         min_ram=min(x[4] for x in vals),zero_cpu=sum(x[0]==0 for x in vals))
        if batch:
            checks[a].update(max_exact_ms=max(x[1] for x in batch)/1e6,
                             two_pass_wall_ms=sum(v[a][1] for _,name,_,v in exact if name.startswith('synthetic'))/2e6)
    per_file = {}
    for f in range(10):
        rec = {}
        for a in labels:
            series = [v[a][f] for _,r,v in raw if r]
            control = [v['base'][f] for _,r,v in raw if r]
            rec[a] = [round(s.mean(x[j]-y[j] for x,y in zip(series,control)),2) for j in range(3)]
        per_file[f'synthetic{f+1:02d}'] = rec
    first = [row[1] for row in load('mix')[:10]]
    totals = {k:sum(x.get(k,0) for x in first) for k in sorted(set().union(*first))}
    data = dict(checks=checks,stats=summarize(raw),by_file=per_file,synthetic=totals)
    print(json.dumps(checks,indent=1))
    for n,t in data['stats'].items():
        print(n,json.dumps(t['summary'],indent=1))
    (D/'results.json').write_text(json.dumps(data,indent=2)+'\n',encoding='ascii',newline='\n')
