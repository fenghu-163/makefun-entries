import json,statistics as st,sys
from pathlib import Path
def read(f):return json.loads(Path(f+'.json').read_bytes())
def warm(f):
 j=read(f)
 a,b=j['warm']
 print(f,a,b)
 for k in j['warm'][a]:
  vals=[sorted(j['warm'][t][k][1:]) for t in [a,b]]
  print(k,*[round(v[q],4) for v in vals for q in [10,18]],round(100*(1-vals[1][10]/vals[0][10]),2))
 d=[x[a]-x[b] for x in j['cpu']]
 print('cpu',*[st.median(x[t] for x in j['cpu']) for t in (a,b)],st.median(d),sum(v>0 for v in d),sum(v<0 for v in d))
def cold(f,n=5):
 j=read(f)
 tags=list(j['hashes'])
 def total(t,k):return [sum(x[k] for x in r[t].values()) for r in j['rounds'][1:n+1]]
 z=st.median(total('null',0))
 row=[z]
 for t in tags[:2]:
  net=sorted(v-z for v in total(t,0))
  row.extend([st.mean(net[1:-1]),st.mean(total(t,1)[:2]),max(x[1] for r in j['rounds'] for x in r[t].values())])
 print(f,n,*[round(x,4) for x in row],round(row[1]-row[4],4))
 return row
for f in sys.argv[1:]:
 if f.startswith('cold'):cold(f)
 else:warm(f)
