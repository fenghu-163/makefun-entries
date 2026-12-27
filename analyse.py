"""Recompute statistics from the ordered, anonymous logs. Units are milliseconds."""
import json
from pathlib import Path
from random import Random
from statistics import mean,median
import sys

out = Path(__file__).resolve().parent/'evidence'


def records(tag):
    return [json.loads(s) for s in (out/(tag+'.jsonl')).read_text().splitlines()]


def warm(tag):
    data = records(tag)
    return {label:{name:[mean(sum(x[i] for x in row[label][:k]) for row in data)/1e6
                         for i in range(2)] for name,k in [('synthetic',1),('all',5)]}
            for label in sorted(data[0])}


def exact(tag):
    data = records(tag)
    assert len(data)==30
    assert [sum(row[1] for row in data[a:b]) for a,b in [(0,17),(17,27),(27,30)]] == [849,83,192]
    return {a:dict(verified=sum(row[1] for row in data),
                   max_wall=max(row[2][a][1] for row in data)/1e6,
                   peak_bytes=max(row[2][a][3] for row in data),
                   min_start_KiB=min(row[2][a][-1] for row in data))
            for a in sorted(data[0][2])}


def trimmed(nums):
    return mean(sorted(nums)[1:-1])


def cold(tag):
    data=records(tag)
    arms=sorted(set(data[0][2])-{'null'})
    assert len(arms) in (2,6)
    counts={len(v) for _,_,row in data for v in row.values()}
    assert counts=={30}
    blocks=len(data)//7
    assert [(i,r) for i,r,_ in data]==[(i,r) for i in range(blocks) for r in range(7)]
    summary={}
    for name,k in [('synthetic',10),('all',30)]:
        for n in (5,6):
            rows=[]
            for i in range(blocks):
                raw=[x[-1] for x in data[i*7+1:i*7+n+1]]
                def total(a,j):
                    return [sum(item[j] for item in r[a][:k])/1e6 for r in raw]
                floor=median(total('null',0))
                cycles=median(total('null',2))
                rows.append({a:[trimmed(total(a,0))-floor,trimmed(total(a,1)),
                                trimmed(total(a,2))-cycles] for a in arms})
            if len(arms)>2:
                summary[name+str(n)]={a:[mean(row[a][j] for row in rows)
                                         for j in range(3)] for a in arms}
                continue
            deltas=[row[arms[0]][0]-row[arms[1]][0] for row in rows]
            rng=Random(20261227)
            samples=sorted(sum(rng.choices(deltas,k=blocks))/blocks for _ in range(10000))
            summary[name+str(n)]=dict(values={a:[mean(row[a][j] for row in rows)
                                                 for j in range(3)] for a in arms},
                                      paired_deltas=deltas,lower95=samples[499],upper95=samples[9500],
                                      savings_lower975=-samples[9750],
                                      positive_net=all(row[a][0]>0 for row in rows for a in arms))
    by_file={}
    for j,(filename,_,_) in enumerate(records('exact1')):
        timed=[r for b,i,r in data if i>0]
        by_file[filename]={a:dict(cpu=mean(r[a][j][0]-r['null'][j][0] for r in timed)/1e6,
                                  wall=mean(r[a][j][1] for r in timed)/1e6,
                                  max_wall=max(r[a][j][1] for _,_,r in data)/1e6,
                                  peak_bytes=max(r[a][j][3] for _,_,r in data))
                           for a in arms}
    (out/(tag+'-files.json')).write_text(json.dumps(by_file,indent=2)+'\n',newline='\n')
    return summary


if __name__=='__main__':
    mode,tag = sys.argv[1:]
    result = {'exact':exact,'warm':warm,'cold':cold}[mode](tag)
    text=json.dumps(result,indent=2)
    (out/(tag+'-summary.json')).write_text(text+'\n',newline='\n')
    print(text)
