from verify import *
from gate import gate
import json,V,A,B,C,AB,ctypes
assert ctypes.windll.kernel32.SetProcessAffinityMask(ctypes.c_void_p(-1),64)
def data(name):
 return {k:((Path('scratch')/k/'x.in').read_bytes(),a.encode()) for k,(a,h) in json.loads(Path(name+'.json').read_text()).items()}
def run(m,d,n):
 cpu=time.process_time_ns();wall=time.perf_counter_ns()
 ret=[m.solve(x) for _ in range(n) for x,y in d.values()]
 w=time.perf_counter_ns()-wall;c=time.process_time_ns()-cpu
 assert ret==[y for _ in range(n) for x,y in d.values()]
 return c/1e6/n,w/1e6/n
def compare(m,d,n,count,label):
 gate(label)
 for p in [V,m]:run(p,d,1)
 rows=[]
 for i in range(count):
  row={}
  for p in ([V,m] if i%2==0 else [m,V]):row[p.__name__]=run(p,d,n)
  rows.append(row)
  Path(label+'.json').write_text(json.dumps(rows))
  if n>1:assert all(x[0]*n>=1000 for x in row.values())
 j=int(n==1)
 r=[1-x[m.__name__][j]/x['V'][j] for x in rows]
 print(label,[median(x[p.__name__][j] for x in rows) for p in (V,m)],median(r),sum(x>0 for x in r))
if __name__=='__main__':
 d=data('orig')
 if len(sys.argv)==1:
  for m in (A,B,C,AB):
   for k in d:
    if (m==A and k=='soup3') or (m==B and k!='soup3') or (m==C and k not in ['soup299','soup51','soup381']):continue
    compare(m,{k:d[k]},1,6,'s'+m.__name__+k)
 else:
  m=globals()[sys.argv[1]]
  compare(m,d,8,8,'warm'+m.__name__)
