"""Rebuild all tables from raw CSV files with only the Python standard library."""
import csv
import json
import math
from pathlib import Path
import statistics as s

EV = Path(__file__).resolve().parent / 'evidence'
cases = json.loads((EV / 'checks.json').read_bytes())['cases']
groups = dict(all=list(cases), orig=list(cases)[:10], held=list(cases)[10:],
              distinct=[k for k,c in cases.items() if c['first']==k],
              heavy3=['soup381','soup299','soup173'])
assert [len(v) for v in groups.values()]==[43,10,33,37,3]


def scan(mode):
    with (EV / (mode + '.csv')).open(encoding='utf8') as f:
        data = list(csv.DictReader(f))
    blocks = [1,2] if mode=='cold' else [1]
    runs = {}
    for r in data:
        key = (int(r['block']),int(r['round']),r['tag'],r['case'])
        assert key not in runs
        runs[key] = r
        assert int(r['available_mib']) >= 1536
        assert int(r['reps']) == (1 if mode=='cold' else 4)
    for b in blocks:
        for i in range(-2 if mode=='cold' else 0, 9):
            tags = 'AB' if i<0 else 'ABN'
            for name in cases:
                values = [runs[b,i,t,name] for t in tags]
                assert sorted(int(x['position']) for x in values)==list(range(len(tags)))
                if mode=='cold':
                    for t in tags:
                        assert int(runs[1,i,t,name]['position'])+int(runs[2,i,t,name]['position'])==len(tags)-1
    assert len(data) == len(cases) * (62 if mode=='cold' else 27)
    return blocks,runs


def trim(xs):
    return s.mean(sorted(xs)[1:-1])


def effect(a,b):
    return 100*(b-a)/b


def half(xs, tick):
    # From the shipped grader/scrape/score.ts and grader/code-heat.ts.
    # Single-entry Yuen half-width. Equal h across the pair cancels the
    # t critical value when combining the two published half-widths.
    n = len(xs)
    h = n-2
    y = sorted(xs)
    y[0],y[-1] = y[1],y[-2]
    t = {5:2.919986,8:2.015048}[n]
    return max(tick,round(1000*t*math.sqrt(s.pvariance(y)*n/(h*(h-1))))/1000)


def metric(r, col='cpu_ns'):
    return int(r[col]) / 1e6 / int(r['reps'])


def series(runs, block, n, names, col='cpu_ns'):
    return {tag:[sum(metric(runs[block,i,tag,name],col) for name in names)
                 for i in range(1,n+1)] for tag in 'ABN'}


def report(mode):
    blocks, runs = scan(mode)
    table = {}
    result = dict(rows=len(runs), min_available_mib=min(int(r['available_mib']) for r in runs.values()),
                  table=table)
    for group,names in groups.items():
        table[group]={}
        for n in (5,8):
            rows=[]
            for b in blocks:
                raw=series(runs,b,n,names)
                ctrl=s.median(raw['N'])
                a,c=[trim(raw[t])-ctrl for t in 'AB']
                w=math.hypot(*(half(raw[t],15.625/(4 if mode=='warm' else 1)) for t in 'AB'))
                row=dict(block=b,A=a,B=c,delta_B_minus_A_ms=c-a,gain_A_pct=effect(a,c),null=ctrl,
                         interval_B_minus_A_ms=[c-a-w,c-a+w],raw_ms=raw,
                         faster_rounds_A=sum(x<y for x,y in zip(raw['A'],raw['B'])),
                         tied_rounds=sum(x==y for x,y in zip(raw['A'],raw['B'])))
                if mode=='cold':
                    cyc=series(runs,b,n,names,'cycles')
                    u,v=[trim(cyc[t])-s.median(cyc['N']) for t in 'AB']
                    row['cycles_gain_A_pct']=effect(u,v)
                rows.append(row)
            a,c=[s.mean(row[t] for row in rows) for t in 'AB']
            table[group][n]=dict(A=a,B=c,delta_B_minus_A_ms=c-a,gain_A_pct=effect(a,c),blocks=rows)
            print(mode,group,n,*(round(x,3) for x in (a,c,effect(a,c))),
                  [round(row['gain_A_pct'],2) for row in rows],
                  [[round(z,2) for z in row['interval_B_minus_A_ms']] for row in rows])
    result['heavy3_share_of_orig_pct']={t:100*table['heavy3'][8][t]/table['orig'][8][t] for t in 'AB'}
    result['max_wall_ms']={}
    result['max_working_set_mib']={}
    result['qualification_mean_wall_ms']={}
    for tag in 'ABN':
        data=[r for r in runs.values() if r['tag']==tag]
        for field,key,scale in [('wall_ns','max_wall_ms',1e6),('peak_bytes','max_working_set_mib',2**20)]:
            if mode=='warm':
                continue
            r=max(data,key=lambda x:int(x[field]))
            result[key][tag]=[int(r[field])/scale,r['case'],int(r['block']),int(r['round'])]
        if mode=='cold' and tag!='N':
            result['qualification_mean_wall_ms'][tag]={k:s.mean(
                sum(metric(runs[b,i,tag,name],'wall_ns') for name in names)
                for b in blocks for i in [-2,-1]) for k,names in groups.items()}
    if mode=='cold':
        result['wall_over_1500ms']=sum(metric(r,'wall_ns')>1500 for r in runs.values())
        result['cpu_tick_ms']=math.gcd(*(int(r['cpu_ns']) for r in runs.values()))/1e6
    return result,runs


def files(allruns):
    rows=[]
    for name,case in cases.items():
        row=dict(case=name,group=case['group'],first=case['first'])
        for mode,runs in allruns.items():
            measured=[r for r in runs.values() if int(r['round'])>0 and r['case']==name]
            def mean(tag,field):
                return s.mean(metric(r,field) for r in measured if r['tag']==tag)
            a,b,z=[mean(t,'cpu_ns') for t in 'ABN']
            row.update({mode + '_'+key:round(value,6) for key,value in
                        dict(A_ms=a-z,B_ms=b-z,null_ms=z,B_minus_A_ms=b-a,
                             A_wall_ms=mean('A','wall_ns'),B_wall_ms=mean('B','wall_ns')).items()})
            if mode=='cold':
                row['cold_B_minus_A_Mcycles']=round(mean('B','cycles')-mean('A','cycles'),6)
                for t in 'AB':
                    data=[r for r in runs.values() if r['case']==name and r['tag']==t]
                    row[t+'_max_wall_ms']=round(max(metric(r,'wall_ns') for r in data),6)
                    row[t+'_max_mib']=round(max(int(r['peak_bytes']) for r in data)/2**20,6)
        rows.append(row)
    for mode in allruns:
        key=mode+'_B_minus_A_ms'
        print(mode,'wins/ties/losses for A:',*[sum((r[key]>0)-(r[key]<0)==z for r in rows) for z in (1,0,-1)])
        print('min/max',[(r['case'],r[key]) for r in sorted(rows,key=lambda x:x[key])[:3]+sorted(rows,key=lambda x:x[key])[-3:]])
    with (EV/'by-file.csv').open('w',encoding='utf8',newline='') as f:
        out=csv.DictWriter(f,fieldnames=list(rows[0]),lineterminator='\n')
        out.writeheader()
        out.writerows(rows)


if __name__=='__main__':
    results={}
    allruns={}
    for mode in ['cold','warm']:
        results[mode],allruns[mode]=report(mode)
    files(allruns)
    (EV/'stats.json').write_text(json.dumps(results,indent=2)+'\n',encoding='utf8',newline='\n')
