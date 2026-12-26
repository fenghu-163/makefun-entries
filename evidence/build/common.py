from pathlib import Path
import os,sys,ctypes,time,json,hashlib,subprocess,statistics as st
D=Path(__file__).resolve().parent
K=D.parent/'knight-astra-20261226'
sys.path.insert(0,str(K))
os.chdir(K)
from verify import *
from bench import timing,trimmed
assert ctypes.windll.kernel32.SetProcessAffinityMask(ctypes.c_void_p(-1),ctypes.c_size_t(1<<24))
pin()
def gate():
 while True:
  a=(ctypes.c_ulonglong*8)()
  a[0]=64
  assert ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(a))
  m=a[2]>>20
  with (D/'ram.log').open('a') as f:print(time.strftime('%H:%M:%S'),sys.argv[1:],m,file=f)
  if m>=1536:return m
  time.sleep(10)
gate()
def sha(x):return hashlib.sha256(x).hexdigest()
def pack(bs):
 return (str(len(bs))+'\n').encode()+b''.join(f'{len(b)} {len(b[0])}\n'.encode()+b'\n'.join(b)+b'\n' for b in bs)
def answers(bs):return ''.join(f'{oracle(b)}\n' for b in bs).encode()
def parse(x):
 it=iter(x.splitlines())
 bs=[]
 for _ in range(int(next(it))):
  h,w=map(int,next(it).split())
  b=[next(it) for i in range(h)]
  assert 3<=h<=100 and 3<=w<=100 and all(len(row)==w for row in b)
  z=b''.join(b)
  assert z.count(b'S')==z.count(b'G')==1 and not set(z)-set(b'#.SG')
  bs.append(b)
 assert 1<=len(bs)<=50 and pack(bs)==x
 return bs
def save(name,bs):
 x=pack(bs)
 y=answers(parse(x))
 (D/(name+'.in')).write_bytes(x)
 (D/(name+'.out')).write_bytes(y)
def setup():
 r=Random(271227)
 save('density',[sample(r,90,90,r.uniform(.15,.4),'corners') for i in range(36)])
 save('mixed',[(corridor(100,100) if i%4==2 else sample(r,100,100,[.02,.35,0,.2][i%4],'isolated' if i%4==3 else 'random')) for i in range(20)])
 bs=[]
 for i in range(50):
  b=[bytearray(x.replace(b'S',b'.').replace(b'G',b'.')) for x in sample(r,70,80,.3)]
  (y,x),(v,u)=r.sample([(a,c) for a in range(70) for c in range(80)],2)
  if i<17:
   v,u=y,x
   for j in range(r.randint(1,3)):
    v,u=r.choice([(v+a,u+c) for a,c in MOVES if 0<=v+a<70 and 0<=u+c<80 and (v+a,u+c)!=(y,x)])
    b[v][u]=46
  b[y][x]=83;b[v][u]=71;bs.append(list(map(bytes,b)))
 save('short',bs)
 for root in [Path('kit/examples'),Path('stress')]:
  for p in root.glob('input/*.in'):
   y=answers(parse(p.read_bytes()))
   assert y==(root/'reference'/(p.stem+'.out')).read_bytes().rstrip()+b'\n'
   (D/p.name).write_bytes(p.read_bytes());(D/(p.stem+'.out')).write_bytes(y)
 (D/'locked.json').write_text(json.dumps({p.name:sha(p.read_bytes()) for ext in ['*.in','*.out'] for p in D.glob(ext)},indent=1))
if __name__=='__main__':setup()
