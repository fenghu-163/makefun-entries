exec(open('common.py').read())
from random import Random
from statistics import median,mean
tag=sys.argv[1]
root=P.cwd()
dirs=[root/'scratch'/i for i in ['in','out','cwd']]
for d in dirs:d.mkdir(parents=True,exist_ok=True)
inp,out,cwd=dirs
env=dict(os.environ,MAKEFUN_INPUT_DIR=str(inp),MAKEFUN_OUTPUT_DIR=str(out))
P('empty.py').write_bytes(b'pass\n')
programs=[root/'v2/main.py',root/(tag+'.py'),root/'empty.py']
# Isolated solver directory for the second arm.
programs[1]=root/'entry/main.py'
assert programs[1].read_bytes()==P(tag+'.py').read_bytes()
class Mem(c.Structure):
 _fields_=[('cb',c.c_ulong),('faults',c.c_ulong),('peak',c.c_size_t),('rest',c.c_size_t*7)]
def timed(i,name,wd=cwd):
 b,ref=fixed[name]
 (inp/'arbitrary.in').write_bytes(b)
 f=out/'arbitrary.out'
 f.unlink(missing_ok=True)
 assert not list(out.iterdir())
 t=time.perf_counter_ns()
 with sp.Popen([sys.executable,'-P','-s',programs[i]],cwd=wd,env=env,stdin=sp.DEVNULL,stdout=sp.PIPE,stderr=sp.PIPE) as p:
  a,e=p.communicate()
  wall=(time.perf_counter_ns()-t)/1e6
  assert not p.returncode and not a and not e and wall<1300,(wall,e,i,name)
  h=c.c_void_p(int(p._handle))
  v=[c.c_uint64() for _ in range(4)]
  assert k.GetProcessTimes(h,*[c.byref(x) for x in v])
  m=Mem()
  assert c.windll.psapi.GetProcessMemoryInfo(h,c.byref(m),c.sizeof(m))
 if i<2:assert list(out.iterdir())==[f] and f.read_bytes()==ref
 return [wall,(v[2].value+v[3].value)/10000,m.peak]
rng=Random(20261228)
def block(r):
 rows=[]
 for j in range(7):
  gate()
  order=rng.sample(range(3),3)
  rows.append({str(i):[timed(i,name) for _ in range(r) for name in syn] for i in order})
 return rows
if len(sys.argv)>2:
 count=int(sys.argv[2])
 for j in range(count):
  if P(tag+"cold"+str(j)+".json").exists():
   for _ in range(7):rng.sample(range(3),3)
   continue
  t=time.time();r=5 if j==9 else 1
  rows=block(r);save(tag+'cold'+str(j),[t,time.time(),r,rows])
  print(tag,j,flush=True)
else:
 gate()
 q=[{str(i):[timed(i,name,wd) for name in syn] for i in [j,1-j]} for j,wd in enumerate([cwd,root])]
 save(tag+'q',q)
 fixed.update(cases('edge')|cases('hold'))
 save(tag+'all',[{name:[timed(i,name) for i in [0,1]] for name in fixed} for _ in range(5)])

