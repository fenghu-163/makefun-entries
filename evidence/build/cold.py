from warm import *
import subprocess,os,ctypes as ct
from ctypes import wintypes
root=Path.cwd()
k=ct.windll.kernel32
def cpu(p):
 vals=[ct.c_uint64() for _ in range(4)]
 h=wintypes.HANDLE(int(p._handle))
 assert k.GetProcessTimes(h,*[ct.byref(x) for x in vals])
 class Mem(ct.Structure):
  _fields_=[('cb',ct.c_ulong),('faults',ct.c_ulong),('peak',ct.c_size_t),('rest',ct.c_size_t*7)]
 m=Mem()
 assert ct.windll.psapi.GetProcessMemoryInfo(h,ct.byref(m),ct.sizeof(m))
 return (vals[2].value+vals[3].value)/10000,m.peak
def launch(program,path,answer):
 out=root/'scratch'/('out'+str(time.time_ns()))
 out.mkdir()
 env=dict(os.environ,MAKEFUN_INPUT_DIR=str(path),MAKEFUN_OUTPUT_DIR=str(out))
 start=time.perf_counter_ns()
 with subprocess.Popen([sys.executable,'-P','-s',program],cwd=root/'scratch',stdin=subprocess.DEVNULL,env=env) as p:
  try:p.wait(timeout=1.5)
  except subprocess.TimeoutExpired:
   p.kill();p.wait();raise
  ms=(time.perf_counter_ns()-start)/1e6
  cost,peak=cpu(p)
  assert p.returncode==0 and ms<1500 and peak<1024**3
 if answer:
  f,=out.iterdir()
  assert f.name==next(path.iterdir()).stem+'.out' and f.read_bytes()==answer
 assert ms<750,ms
 return ms,cost,peak
def runset(name,rev=False):
 tests=data(name)
 label='cold'+name+str(int(rev))
 order=[0,1,2];random.Random(72170).shuffle(order)
 rows=[]
 for r in range(-2,9):
  gate(label+str(r))
  seq=([0,1] if r==-2 else [1,0]) if r<0 else order[r%3:]+order[:r%3]
  for i in (seq[::-1] if rev else seq):
   for key,(_,ans) in tests.items():
    rows.append([r,key,i,*launch(progs[i],root/'scratch'/key,ans if i!=2 else None)])
  Path(label+'.json').write_text(json.dumps(rows))
  print(label,r)
if __name__=='__main__':
 progs=[root/d/'main.py' for d in ['base','entry','empty']]
 progs[2].parent.mkdir(exist_ok=True)
 progs[2].write_bytes(b'pass\n')
 runset(sys.argv[1],len(sys.argv)>2)
