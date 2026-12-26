from verify import *
from gate import gate
import V,A,B,C,AB
gate('routes')
rng=random.Random(72167)
for m in (V,A,B,C,AB):
 calls=[]
 def trace(frame,event,arg):
  if event=='call' and frame.f_code.co_name in ('band','sparse','evolve'):calls.append(frame.f_code.co_name)
 count=0
 for h,w in [(499,501),(500,500),(3,64)]+[z for k in (63,64,65) for z in [(k,4000),(4000,k)]]:
  for size in [0,1,1599,1600,1601]:
   if size>h*w:continue
   p=[divmod(i,w) for i in rng.sample(range(h*w),size)]
   for t in (0,1):
    d=render(h,w,1,t,p)
    calls.clear()
    sys.setprofile(trace)
    out=m.solve(d)
    sys.setprofile(None)
    expected='band' if h==3 and t else 'sparse' if h*w>=250000 and min(h,w)>=64 and size<=1600 else 'evolve'
    assert calls[0]==expected and out==oracle(h,w,1,t,set(p))
    count+=1
 print(m.__name__,count)
