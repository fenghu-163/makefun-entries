"""Read-only checks of the recorded experiment. No solver code is executed."""
import json
from pathlib import Path
from statistics import mean

p = Path(__file__).resolve().parent
e = p/'evidence'


def load(name):
    return json.loads((e/(name+'.json')).read_bytes())


def rows(name):
    return [json.loads(line) for line in (e/(name+'.jsonl')).read_bytes().splitlines()]


mapping = load('mapping')
labels = sorted(mapping)
assert len(labels) == 6
for a,m in mapping.items():
    assert len(m['files']) == 5
    assert sum(f['bytes'] for f in m['files'].values()) == m['total'] <= 1048576
assert mapping['F']['commit']=='5dbb7e493063e9f7e5fa08bb61a157bfbe792e64'
assert mapping['E']['version']=='shapes'
assert [row[0] for row in rows('public')] == labels
for a,commit,scores,valid,reproduced,dirty in rows('public'):
    assert commit == mapping[a]['commit']
    assert valid and reproduced and not dirty and scores==dict(passed=1,score=100,tests_passed=3,tests_total=3)
    grade = load('grade-'+a)
    assert grade['commit']==commit and grade['scores']==scores and grade['reproduced']
    assert grade['valid'] and not grade['dirty']
    assert [part['earned'] for part in grade['parts']]==[34,33,33]
    assert not grade['eligibility']['prize_eligible']
    assert set(grade['eligibility']['reasons'])=={'no_transcripts','cost_unpriced'}

files = [(name,n) for name,n,_ in rows('exact1')]
assert files==[(name,n) for name,n,_ in rows('exact2')]
assert len(set(name for name,_ in files))==30
assert [sum(n for _,n in files[i:j]) for i,j in [(0,10),(10,13),(13,17),(17,27),(27,30)]]==[534,59,256,83,192]
assert len(rows('permuted'))==36 and sum(x[2] for x in rows('permuted'))==708
assert all(x[-1]==labels for x in rows('permuted'))
assert len(rows('screen'))==len(labels)
measurements = {a:[] for a in labels+['null']}
for tag in ['exact1','exact2']:
    for name,n,observations in rows(tag):
        assert sorted(observations)==labels
        for a,record in observations.items():
            measurements[a].append(record)
for tag,blocks,arms in [('trial',1,labels),('final',12,['E','F']),('secondary',12,['D','F'])]:
    data=rows(tag)
    assert [(i,r) for i,r,_ in data]==[(b,t) for b in range(blocks) for t in range(7)]
    for i,r,observations in data:
        assert sorted(observations)==arms+['null']
        for a,series in observations.items():
            assert len(series)==30
            measurements[a].extend(series)
details={}
for a,lst in measurements.items():
    assert all(cpu>=0 and 0<wall<1_300_000_000 and ticks>0 and peak>0 and free>=1536*1024
               for cpu,wall,ticks,peak,free in lst)
    details[a]=dict(count=len(lst),min_start_KiB=min(row[4] for row in lst),
                    max_wall_ms=max(row[1] for row in lst)/1e6,peak_bytes=max(row[3] for row in lst),
                    zero_cpu=sum(row[0]==0 for row in lst))
assert sum(d['count'] for d in details.values())==16950
print('Process checks',details)
for tag,arm in [('final','E'),('secondary','D')]:
    table=load(tag+'-files')
    for measure in ['cpu','wall']:
        diffs={name:v[arm][measure]-v['F'][measure] for name,v in table.items()}
        print(measure,arm,'slower',sum(v>0 for v in diffs.values()),'of',len(diffs),
              'largest',max(diffs.items(),key=lambda x:x[1]))
    for key,row in load(tag+'-summary').items():
        (x,_,_), (b,_,_) = row['values'][arm],row['values']['F']
        delta=row['paired_deltas']
        assert abs(mean(delta)-(x-b))<1e-8
        print(key,arm,'savings %',100*(1-x/b),'wins/ties/losses',sum(v< -1e-8 for v in delta),
              sum(abs(v)<=1e-8 for v in delta),sum(v>1e-8 for v in delta),
              '95% one-sided lower bound of savings ms',-row['upper95'])
print('All checks passed')
