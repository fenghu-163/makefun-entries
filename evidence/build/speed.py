from common import *
a,b,run=sys.argv[1:]
tags=[a,b]
lock=json.loads((D/'locked.json').read_text())
assert all(sha((D/f).read_bytes())==v for f,v in lock.items())
screen=sorted([f[:-3] for f in lock if f.endswith('.in') and f[:-3] not in ['short','mixed','density']])
ten='p1-practice blocked long tree open thin unreachable density mixed short'.split()
data={f:((D/(f+'.in')).read_bytes(),(D/(f+'.out')).read_bytes()) for f in set(screen+ten+['single'])}
src={t:D/(t+'.py') for t in tags+['null']}
def cold(t,f):
 x,y=data[f]
 base=D/'scratch'/os.urandom(8).hex()
 inp=base/'input';out=base/'output'
 inp.mkdir(parents=True);out.mkdir()
 name='k'+os.urandom(5).hex()
 (inp/(name+'.in')).write_bytes(x)
 env=dict(os.environ,MAKEFUN_INPUT_DIR=str(inp),MAKEFUN_OUTPUT_DIR=str(out),TEMP=str(base),TMP=str(base))
 start=time.perf_counter_ns()
 with subprocess.Popen([sys.executable,'-P','-s',str(src[t])],cwd=base,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE) as p:
  o,e=p.communicate(timeout=2)
  wall=(time.perf_counter_ns()-start)/1e6
  cpu=timing(p)
  assert wall<2000 and not (p.returncode or o or e),e
 dest=out/(name+'.out')
 assert list(out.iterdir())==[dest] and dest.read_bytes()==(b'' if t=='null' else y)
 return cpu,wall
result=dict(python=sys.version,ram=gate(),hashes={t:sha(p.read_bytes()) for t,p in src.items()},checks='exact bytes')
def dump(): (D/(run+'.json')).write_text(json.dumps(result))
if run.startswith('cold'):
 result['rounds']=[]
 for i in range(9 if run=='cold0' else 6):
  gate()
  order=tags+['null']
  if (i+int(run[-1]))%2:order.reverse()
  result['rounds'].append({t:{f:cold(t,f) for f in ten} for t in order})
  dump()
else:
 result['io']={t:[{f:cold(t,f) for f in ['single','max']} for _ in range(2)] for t in tags}
 solve={}
 for t in tags:
  ns={'__name__':'test'}
  exec(src[t].read_bytes(),ns)
  solve[t]=ns['solve']
 warm=result['warm']={t:{} for t in tags}
 for f in screen:
  x,y=data[f]
  for t in tags:
   vals=warm[t][f]=[]
   for i in range(22):
    start=time.perf_counter_ns()
    z=solve[t](x)
    vals.append((time.perf_counter_ns()-start)/1e6)
    assert z.encode()==y
 cpu=result['cpu']=[]
 n=28
 for i in range(7):
  gate()
  pair={}
  for t in tags[::1 if i%2==0 else -1]:
   start=time.process_time_ns()
   for _ in range(n):
    for f in screen:z=solve[t](data[f][0])
   elapsed=(time.process_time_ns()-start)/1e6
   assert elapsed>=1000
   pair[t]=elapsed/n
  cpu.append(pair);dump()
 print(run,cpu,st.median(x[a]-x[b] for x in cpu))
