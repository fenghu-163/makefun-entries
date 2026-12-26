from verify import *
from gate import gate
import V,A,B,C,AB,inspect
gate('matrix')
mods=[V,A,B,C,AB]
exec(inspect.getsource(oracle).split('    checksum')[0].replace('def oracle','def cells_after')+'    return cells')
N=0
def test(h,w,t,p,steps,full=True):
 global N
 p={(r%h,c%w) for r,c in p}
 x=sum(1<<(r*(w+1)+c) for r,c in p) if full else 0
 q=p;i=0
 for g in sorted(set(steps)):
  q=cells_after(h,w,g-i,t,q);i=g
  data=render(h,w,g,t,p);ans=oracle(h,w,0,t,q)
  if full:y=sum(1<<(r*(w+1)+c) for r,c in q)
  for m in mods:
   assert m.solve(data)==ans,(m,h,w,t,g,p)
   if full:
    assert m.evolve(x,h,w,g,t)==y,(m,h,w,t,g,p)
    if h==3 and t:assert m.band(x,w,g)==y
  N+=1
for k in range(4096):
 for t in range(2):test(3,4,t,[divmod(i,4) for i in range(12) if k>>i&1],range(6))
print('exhaustive',N)
for t in range(2):
 for h,w in [(3,3),(3,31),(4,3),(5,7),(7,5),(31,67)]+[(9,j) for j in (29,30,31,32,33,63,64,65)]:
  for p in [[],[divmod(i,w) for i in range(h*w)],[(0,0)],[(0,0),(-1,-1)],[(0,-1),(-1,0)],[(0,0),(0,-1),(-1,0),(-1,-1)],[(0,j) for j in (-1,0,1)],[(0,1),(0,2),(-1,1),(1,0),(2,-1)]]+[place(GLIDER,-1,-1,j) for j in range(4)]:test(h,w,t,p,range(34))
 for w in (3,4,63,64,65,131):
  for u in range(4):test(3,w,t,[(r+u,c) for c in range(w) for r in range(c%4 if u<3 else 3*(c%2))],range(34))
 rng=random.Random(72166)
 for p in [place(BLOCK,3,4),place(BLINK,3,4),[divmod(i,13) for i in range(117) if rng.random()<.4]]:test(9,13,t,p,[1499,1500,1501,1535,1536,1537,18005])
print('small cumulative',N)
rng=random.Random(72167)
for h,w in [(499,501),(500,500)]+[z for k in (63,64,65) for z in [(k,4000),(4000,k)]]:
 for size in [0,1,1599,1600,1601]:
  p=[divmod(i,w) for i in rng.sample(range(h*w),size)]
  for t in range(2):test(h,w,t,p,range(3),False)
for n in (1,16,31,32):
 for d in range(2*n-1,2*n+2):
  for t in range(2):
   for h,w in [(64,4000),(4000,64)]:
    p=[(30+j,50+i) for i in (0,d) for j in range(3)]+[(0,0),(-1,0),(0,-1),(-1,-1),(1,0)]
    test(h,w,t,p if h==64 else [(c,r) for r,c in p],[n,31,32,33,63,64,65],False)
print('all passed per solver',N)
