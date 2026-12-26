from test import *
import hashlib
def diagnostic(who):
    s=(BASE/who/'main.py').read_text()
    for old,new in [
        ('while active:', 'while active:\n            counts[0]+=1'),
        ('if board in closed:', 'trace.update(board.to_bytes(11,"little"))\n            if board in closed:'),
        ('closed.add(board)', 'closed.add(board)\n            counts[1]+=1'),
        ('if not t:', 'if not t:\n                    counts[2]+=1'),
        ('bucket = by_tile[t]', 'counts[3]+=1\n                    bucket = by_tile[t]'),
        ('return h + 2 * penalty','counts[4:]=[sum(map(len,waiting.values())),len(active)]\n                        return h + 2 * penalty')]:
        assert s.count(old)==1
        s=s.replace(old,new)
    ns={'__name__':'diag'}
    exec(s,ns)
    return ns
solvers=[diagnostic(who) for who in 'AB']
data=[]
for key,answers in load('expected.json').items():
    rows=parse((BASE/key/(key.split('_',1)[1]+'.in')).read_bytes())
    for i,(row,answer) in enumerate(zip(rows,answers,strict=True)):
        gate('diagnostic')
        results=[]
        for ns in solvers:
            ns['counts']=[0]*6
            ns['trace']=hashlib.sha256()
            assert ns['solve'](*row)==answer
            results.append(ns['counts']+[ns['trace'].hexdigest()])
        assert results[0]==results[1]
        data.append([key,i,*results[0]])
emit('trace.json',data)
print(len(data),[sum(x[i] for x in data) for i in range(2,8)],min(observations))
