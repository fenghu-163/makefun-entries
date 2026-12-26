from common import *
import uuid
F=json.loads((E/'oracle.json').read_text())
def file(ds,y):return pack(ds),''.join('%d\n'%i for i in y).encode()
files={k:file(*v) for k,v in F.items()}
if __name__=='__main__':
 gate()
 vs={k:load(k) for k in 'VABC'}
 old=runpy.run_path(str(P/'v1/main.py'))
 r=Random(93)
 mixes=[]
 for name,(ds,y) in F.items():
  data,out=files[name]
  for k,m in vs.items():assert m['solve'](data)==out
  for d,v in zip(ds,y):
   n=len(d)
   order=list(range(n))
   r.shuffle(order)
   a=[[d[i][j] for j in order] for i in order]
   mixes.extend([(d,v),(a,v)])
   if max(map(max,d))<1000000:mixes.append(([[w+(i!=j) for j,w in enumerate(row)] for i,row in enumerate(d)],v+n))
   if name.startswith('force'):assert old['tour'](d)==v
 mixes.append(mixes[0])
 r.shuffle(mixes)
 for i in range(0,len(mixes),32):
  data,out=file(*zip(*mixes[i:i+32]))
  for k,m in vs.items():assert m['solve'](data)==out
  files['mix'+str(i)]=(data,out)
 def prim(d,mask):
  p={i for i in range(len(d)) if mask>>i&1}
  q={p.pop()}
  s=0
  while p:
   w,j=min((d[i][j],j) for i in q for j in p)
   s+=w
   q.add(j)
   p.remove(j)
  return s
 for k in vs:
  m={}
  hits=[]
  exec(src(k).read_text().replace('2500 if n <= 14 else 10000','0'),m)
  def profile(f,e,a):
   if e=='call' and f.f_code.co_name=='halfway':hits.append(1)
  for name in ['force0','force18']:
   for d,v in zip(*F[name]):
    hits.clear()
    sys.setprofile(profile)
    assert m['tour'](d)==v
    sys.setprofile(None)
    assert len(hits)==1
  print(k,'forced 36',flush=True)
 for k in 'VAB':
  seq=[]
  m=dict(seq=seq,prim=prim)
  t=src(k).read_text().replace('nodes += 1','nodes += 1; seq.append((a,b,mask,paid,allowed))')
  if k=='B':t=t.replace('k = (choices','assert choices; k = (choices').replace('rest ^= bit','assert bit and not bit & (bit-1); rest ^= bit').replace('trees[mask] = bound = total','assert total == prim(reduced,mask); trees[mask] = bound = total')
  exec(t,m)
  for name in ['s'+str(i) for i in range(10)]+['random','heavy','plane','cluster','p1-practice']:
   assert m['solve'](files[name][0])==files[name][1]
  if k=='V':base=seq
  else:assert seq==base
  print(k,'visits',len(seq),flush=True)
 (E/'hashes.json').write_text(json.dumps({k:[sha(i),sha(o)] for k,(i,o) in files.items()}))
 gate()
 job=root/'scratch'
 inp=job/'in'
 out=job/'out'
 for x in [inp,out]:x.mkdir(exist_ok=True)
 env=dict(os.environ,MAKEFUN_INPUT_DIR=str(inp),MAKEFUN_OUTPUT_DIR=str(out),TEMP=str(job),TMP=str(job))
 (job/'empty.py').write_bytes(b'')
 with (E/'cold.csv').open('w') as log:
  for rr in range(2):
   for idx,(name,(data,ans)) in enumerate(files.items()):
    if name.startswith('mix') and name!='mix0':continue
    tag=uuid.uuid4().hex
    a=inp/(tag+'.in')
    b=out/(tag+'.out')
    a.write_bytes(data)
    cap={16:1900,15:1000}.get(max(map(len,F[name][0])) if name in F else 16,800)
    order='VABC_'
    off=(rr+idx)%5
    for k in order[off:]+order[:off]:
     path=src(k) if k!='_' else job/'empty.py'
     start=time.perf_counter_ns()
     p=sp.Popen([sys.executable,'-P','-s',str(path)],env=env,cwd=job,stdin=sp.DEVNULL,stdout=sp.PIPE,stderr=sp.PIPE)
     streams=p.communicate(timeout=8)
     ms=(time.perf_counter_ns()-start)/1e6
     vals=[ctypes.c_ulonglong() for _ in range(4)]
     assert ctypes.windll.kernel32.GetProcessTimes(ctypes.c_void_p(int(p._handle)),*(ctypes.byref(x) for x in vals))
     cpu=(vals[2].value+vals[3].value)/10000
     print(rr,name,k,ms,cpu,cap,sep=',',file=log,flush=True)
     assert not p.returncode and streams==(b'',b'') and a.read_bytes()==data
     if k!='_':
      assert list(out.iterdir())==[b] and b.read_bytes()==ans
      b.unlink()
    a.unlink()
 print('cold done')
