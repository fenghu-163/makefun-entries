from common import *
gate()
o=runpy.run_path('V/verify.py')
F={}
def add(name,ds):
 y=[o['forward'](d) for d in ds]
 for d,v in zip(ds,y):
  if len(d)<=8:assert o['brute'](d)==v
 F[name]=[ds,y]
 return y
for path in sorted((P/'kit/examples/input').glob('*.in')):
 it=iter(path.read_bytes().splitlines())
 ds=[[list(map(int,next(it).split())) for j in range(int(next(it)))] for i in range(int(next(it)))]
 assert add(path.stem,ds)==list(map(int,(P/'kit/examples/reference'/(path.stem+'.out')).read_bytes().split()))
for i,ds in enumerate(suite()):add('s'+str(i),ds)
assert sha(b''.join(('%d\n'%v).encode() for ds,y in F.values() for v in y))=='199f136fbf96976a61d577468f27777c8c3d15238288117abad357d3de5e9611'
r=Random(8686)
for kind,j,v in zip('random heavy plane cluster'.split(),[19,19,13,20],[2920795,14563089,377666,1203765]):
 assert add(kind,[[matrix(16,kind,r) for i in range(36)][j]])==[v]
print('109 OK',flush=True)
r=Random(238920)
for n,t in [(16,1),(15,1),(14,32)]:assert add('split'+str(n),[matrix(n,'split',r) for _ in range(t)])==[2 if n!=15 else 1]*t
r=Random(7)
ds=[matrix(16,k,r) for k in ['zero','flat','flat']]
ds[2][0][1]=ds[2][1][0]=0
ds.extend(matrix(11,k,r) for k in 'tiny planted binary cluster groups'.split())
for k in ['tree','star','plane','random']:
 d=matrix(10,k,r)
 if k!='star':
  for i in range(2,10):d[i][1]=d[1][i]=d[i][0]
  d[1][0]=d[0][1]=0
 ds.append([row[:] for row in d])
 d[1][3]=d[3][1]=d[1][3]+1
 ds.append(d)
assert add('edge',ds)[:3]==[0,16000000,15000000]
r=Random(271828)
forced={}
exec(src('V').read_text().replace('2500 if n <= 14 else 10000','0'),forced)
hits=[]
def trace(f,e,a):
 if e=='call' and f.f_code.co_name=='halfway':hits.append(1)
ds=[]
for n in range(8,17):
 for k in ['random','heavy','small','plane']:
  while True:
   d=matrix(n,k,r)
   hits.clear()
   sys.setprofile(trace)
   v=forced['tour'](d)
   sys.setprofile(None)
   if hits:break
  assert len(hits)==1
  ds.append(d)
for i in range(0,36,18):add('force'+str(i),ds[i:i+18])
r=Random(271829)
hard=[[matrix(n,k,r) for i in range(8)] for n in range(11,17) for k in ['random','heavy','small']]
upper=load('V')['upper']
for i,ds in enumerate(hard):
 y=add('hard'+str(i),ds)
 print('hard',i,[j for j,(d,v) in enumerate(zip(ds,y)) if min(upper(d,x) for x in range(len(d)))>v],flush=True)
for i,ds in enumerate(suite(26843)):add('h'+str(i),ds)
(E/'oracle.json').write_text(json.dumps(F,separators=(',',':')))
print(len(F),sum(len(ds) for ds,y in F.values()))
