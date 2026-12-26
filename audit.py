"""Offline checks against the committed measurements. No kit or native APIs required."""
from collections import Counter
import csv
from decimal import Decimal as D
from hashlib import sha256
import json
from pathlib import Path
import re
from statistics import median

root = Path(__file__).resolve().parent
ev = root/'evidence'
doc = (root/'BLIND.md').read_text(encoding='utf8')
for target in re.findall(r'\]\(([^)]+)\)',doc):
    assert (root/target).is_file(), target

def data(name):
    return json.loads((ev/name).read_bytes())

def digest(p):
    return sha256(p.read_bytes()).hexdigest()

def read(name):
    with (ev/name).open(encoding='utf8') as f:
        return list(csv.DictReader(f))

assert __debug__
samples = data('checks.json')
files = read('by-file.csv')
assert len(samples['cases']) == len(files) == 43
assert len(set(v['sha'] for v in samples['cases'].values())) == 37
assert list(samples['cases']) == [r['case'] for r in files]
for name,sha in samples['hashes'].items():
    assert digest(root/'blind'/name) == sha
assert digest(root/'history/v1.py') == 'ee99b2b3b6a6bb5d48348c37a25418fd2d5b118f38f69e84e06a3bbd4dad3ab0'
assert digest(ev/'blind-orca.json') == '9822e7c5a167faab5d20a7d0d42863d7dd2178670c80aa2dfe30ad7cc3c374b1'
export = data('blind-orca.json')['result']
assert export['limited'] and len(export['entries'])==27
assert len(data('kit.json'))==16
log=(ev/'verify.log').read_text(encoding='utf8')
assert log.count('small boards 2548 passed') == log.count('boundary boards 78 passed') == 2
for t in 'AB':
    grade=(ev/('grade-'+t+'.txt')).read_text(encoding='utf8')
    assert '"passed":1,"score":100,"tests_passed":2,"tests_total":2' in grade
    assert 'reproduced byte for byte' in grade
    assert samples['hashes'][t+'.py'] in log
for mode,expected,inventory in [('cold',D('2.624'),(22,7,14)),('warm',D('3.260'),(26,5,12))]:
    raw=read(mode+'.csv')
    assert min(int(row['available_mib']) for row in raw)>=1536
    if mode=='cold':
        assert Counter(r['tag'] for r in raw)=={'A':946,'B':946,'N':774}
        assert max(int(r['wall_ns']) for r in raw)<1_500_000_000
    else:
        assert Counter(r['tag'] for r in raw)=={'A':387,'B':387,'N':387}
    rounds=Counter()
    diff=Counter()
    for r in raw:
        nr=int(r['round'])
        if nr>0:
            t=r['tag']
            ms=D(r['cpu_ns'])/D(r['reps'])/10**6
            rounds[(int(r['block']),t,nr)]+=ms
            diff[r['case']]+=ms*{'A':-1,'B':1,'N':0}[t]
    blocks=2 if mode=='cold' else 1
    result=data('stats.json')[mode]
    for count in (5,8):
        def series(b,t):
            return [rounds[b,t,i] for i in range(1,count+1)]
        def net(b,t):
            values=series(b,t)
            return (sum(values)-max(values)-min(values))/(count-2)-median(series(b,'N'))
        a,b=[sum(net(j,t) for j in range(1,blocks+1))/blocks for t in 'AB']
        source=result['table']['all'][str(count)]
        for t,x in zip('AB',[a,b]):
            assert abs(x-D(str(source[t])))<D('0.000001')
            assert f'{x:.3f}' in doc
        pct=round(100*(b-a)/b,3)
        if count==8:
            assert pct==expected
        print(mode,count,round(a,3),round(b,3),pct)
    assert tuple(sum((x>0)-(x<0)==z for x in diff.values()) for z in (1,0,-1))==inventory
    for row in files:
        name=row['case']
        assert D(row[mode+'_B_minus_A_ms'])==round(diff[name]/(8*blocks),6)
        if diff[name]<0:
            assert ('\x60'+name+'\x60') in doc
print('PASS. Materials, checks, full-set timings, per-file deltas and unmodified Orca snapshot.')
