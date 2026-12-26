from check import *
from statistics import median
assert 'cold done' in Path('check.log').read_text(encoding='utf-16')
for k in 'VABC':
 g=json.loads((E/(k+'grade.log')).read_bytes())
 assert g['valid'] and g['result']['performance']['scores']==dict(score=100,passed=1,tests_passed=2,tests_total=2)
for k in 'ABC':
 gate()
 f={v:load(v)['solve'] for v in 'V'+k}
 for name,ds,reps in [('suite',[files['s'+str(i)] for i in range(10)],165),('practice',[files['p1-practice']],40),*[(n,[files[n]],1 if n=='plane' else 16) for n in ['random','heavy','plane','cluster']]]:
  def run(v,n):
   solve=f[v]
   t=time.perf_counter_ns()
   c=time.process_time_ns()
   for _ in range(n):
    for data,out in ds:assert solve(data)==out
   return [(time.process_time_ns()-c)/1e6/n,(time.perf_counter_ns()-t)/1e6/n]
  for v in f:run(v,2)
  rows=[{v:run(v,reps) for v in ('V'+k if i%2==0 else k+'V')} for i in range(7)]
  (E/(k+name+'.json')).write_text(json.dumps(rows))
  print(k,name,reps,[[round(median(r[v][i] for r in rows),5) for i in [0,1]] for v in f],flush=True)
  if name=='suite':
   ratios=[r[k][0]/r['V'][0] for r in rows]
   print(ratios,median(ratios),sum(x<1 for x in ratios),flush=True)
