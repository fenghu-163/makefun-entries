from verify import *
from gate import gate
import inspect,V,A,B,C,AB,json
gate('held')
def cases():
 for seed in (72168,72169):
  ns=globals().copy()
  exec(inspect.getsource(pack).replace('72164',str(seed)),ns)
  for name,d in ns['pack']():
   yield str(seed)+name,d
   if seed==72168 and name in ('ships','gun','acorn'):
    head,grid=d.split(b'\n',1)
    h,w,g,t=map(int,head.split())
    coords=[divmod(i,w+1) for i,b in enumerate(grid) if b==35]
    yield 'turn'+name,render(w,h,g,t,[(c+7,h-1-r+11) for r,c in coords])
  rng=random.Random(seed)
  for h,w,g,t,f in [(380,510,1010,0,.3),(300,360,1347,1,.45),(50,65,18000,1,.38),(170,210,4000,0,.31),(3,4901,6400,1,.37)]:
   yield str(seed)+'near'+str(h),render(h,w,g,t,[divmod(i,w) for i in range(h*w) if rng.random()<f])
def save(name,it):
 res={}
 for k,d in it:
  ans=checked_reference(d)
  for m in [V,A,B,C,AB]:assert m.solve(d)==ans,(m,k)
  path=Path('scratch')/k
  path.mkdir(exist_ok=True)
  (path/'x.in').write_bytes(d)
  res[k]=[ans.decode(),hashlib.sha256(d).hexdigest()]
  print(k,res[k])
 Path(name+'.json').write_text(json.dumps(res))
save('orig',pack())
save('held',cases())
