from pathlib import Path
import os,sys,subprocess as s,hashlib,json,ctypes as c,time
root=Path.cwd()
out=root/'kt-prov'/'evidence2'
out.mkdir(exist_ok=True)
w=root/'kt-local'
w.mkdir(exist_ok=True)
k=c.windll.kernel32
assert k.SetProcessAffinityMask(c.c_void_p(-1),8)
def gate():
 b=(c.c_ulonglong*8)();b[0]=64
 while True:
  assert k.GlobalMemoryStatusEx(b)
  if b[2]>=1536*2**20:return b[2]//2**20
  time.sleep(5)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
for t,key in [('kenkencage','blindB'),('tsp','fixplan')]:
 d=json.loads((root/f'five-provenance-20261227/repo/evidence/{t}.json').read_bytes())
 a=d['candidates'][key];r=w/t;m=a['commit'];kit=root/d['kit']['folder']
 for file,h in d['kit']['fileChecks'].items():assert sha(kit/file)==h,file
 gate()
 if not r.exists():s.check_call(['git','clone','--no-local','--no-checkout',a['folder'],r])
 def git(*args):return s.check_output(['git','-C',r,*args]).decode().strip()
 git('-c','core.autocrlf=false','checkout','--detach',m)
 assert git('rev-parse','HEAD')==m and not git('status','--porcelain') and set(git('ls-files').splitlines())==set(a['files'])
 for f,v in a['files'].items():assert sha(r/f)==v['sha256'] and git('rev-parse',m+':'+f)==v['gitBlob']
 z={'candidate':a,'sessions':{},'runs':{}}
 if t=='kenkencage':
  gate();s.check_call([sys.executable,r/'build.py'],cwd=w)
  assert (w/'domains.txt').read_bytes()==(r/'domains.txt').read_bytes()
  z['rebuiltAsciiLF']=sha(w/'domains.txt');assert all(i==10 or 32<=i<=126 for i in (w/'domains.txt').read_bytes())
 sessions=[]
 for role,v in d['nativeLocatorsOnly'].items():
  n=v['nativeFile'];p=Path(os.environ['CODEX_HOME'])/'sessions'/n[8:18].replace('-','/')/n
  assert sha(p)==v['sha256']
  sessions+=['--session',str(p)]
  hits=[]
  for i,line in enumerate(p.open(encoding='utf8'),1):
   o=json.loads(line);b=o.get('payload',{})
   if o['type']=='response_item' and b.get('type') in ('function_call','custom_tool_call'):
    names=[f for f in a['files'] if f in line]
    if names:hits.append([i,o['timestamp'],b.get('name'),names])
  z['sessions'][role]=[v['nativeId'],sha(p),hits]
 env=dict(os.environ,TEMP=str(w),TMP=str(w),UV_THREADPOOL_SIZE='1',NODE_OPTIONS='--v8-pool-size=1',PATH=str(kit.parent/'bin')+';'+os.environ['PATH'])
 for op,args in [('grade-local',['--kit','.','--bot',r,'--commit',m,'--driver','process','--json']),('check',['--kit','.','--repo',r,'--json']),('bundle',['--repo',r,'--no-discover','--prompt-origin','other','--prompt-via','Orca orchestration worker dispatch','--dry-run','--json',*sessions])]:
  ram=gate();q=s.run(['node','cli/makefun.mjs',op,*args],cwd=kit,env=env,capture_output=True)
  print(t,op,ram,q.returncode,q.stdout[:180],q.stderr[:220],flush=True)
  for ext,data in [('out',q.stdout),('err',q.stderr)]: (out/f'{t}-{op}.{ext}').write_bytes(data)
  time.sleep(2)
  z['runs'][op]=[ram,q.returncode]
 (out/f'{t}.json').write_text(json.dumps(z,indent=2))
