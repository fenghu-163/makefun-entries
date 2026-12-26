from pathlib import Path
import subprocess as s,os,hashlib,json,ctypes as c,time
root=Path.cwd()
out=root/'kt-freeze-final/evidence'
out.mkdir(exist_ok=True)
w=root/'kt-freeze-final'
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
def git(p,*args):return s.check_output(['git','-C',p,*args]).decode().strip()
jobs=[]
for t,pin,blind in [('kenkencage','5dbb7e49','16838d122d081931a0b0d0f662965be581ac93fc'),('tsp','45df0aae','71f13f00c2ba7c4ff3328b70e6883cc2e3a22fcb7b16f397ecd4bbe65112b10f')]:
 gate()
 d=json.loads(git('five-provenance-20261227/repo','show','db55bd21c0b07433640c83b08d538f4656c9502d:evidence/'+t+'.json'))
 a=d['candidates']['blindB' if t=='kenkencage' else 'fixplan'];m=a['commit'];r=w/t;kit=root/d['kit']['folder']
 assert m.startswith(pin) and git(a['folder'],'rev-parse','HEAD')==m
 for f,h in d['kit']['fileChecks'].items():assert sha(kit/f)==h,f
 if not r.exists():s.check_call(['git','clone','-q','--no-local','--no-checkout',a['folder'],r])
 git(r,'-c','core.autocrlf=false','checkout','-q','--detach',m)
 assert not git(r,'status','--porcelain') and set(git(r,'ls-files').splitlines())==set(a['files'])
 for f,v in a['files'].items():assert sha(r/f)==v['sha256'] and git(r,'rev-parse',m+':'+f)==v['gitBlob'] and (r/f).stat().st_size==v['bytes']
 assert blind in a['files']['main.py'].values()
 if t=='kenkencage':assert a['files']['domains.txt']['gitBlob']=='8769d0ec3c4a8adf739b4407b2030b7fc281a3fb'
 jobs.append((t,r,m,kit,dict(commit=m,files=a['files'],kit=d['kit']['fileChecks'],blind=blind)))
 print(t,m,flush=True)
for t,r,m,kit,z in jobs:
 time.sleep(3)
 env=dict(os.environ,TEMP=str(w),TMP=str(w),UV_THREADPOOL_SIZE='1',NODE_OPTIONS='--v8-pool-size=1',PATH=str(kit.parent/'bin')+';'+os.environ['PATH'])
 dest=out/(t+'.out')

 z['ramMiB']=gate()
 q=s.run(['node','cli/makefun.mjs','grade-local','--kit','.','--bot',r,'--commit',m,'--driver','process','--json'],cwd=kit,env=env,capture_output=True)
 dest.write_bytes(q.stdout);(out/(t+'.err')).write_bytes(q.stderr)
 j=json.loads(q.stdout);z['scores']=j['result']['performance']['scores'];z['exit']=q.returncode
 print(t,z['ramMiB'],z['scores'],flush=True)
 (out/(t+'.json')).write_text(json.dumps(z,indent=2))
 assert not q.returncode and j['valid'] and j['l1']['reproduced'] and j['bot']['commit']==m and not j['bot']['dirty'] and z['scores']['score']==100

b='kenkencage-build-20261227/repo'
rev='2fd41ef24e4e5f3953c9ac209fa950088f9f4f41:evidence/blind/'
assert git(b,'rev-parse',rev+'B.py')==jobs[0][-1]['files']['main.py']['gitBlob']
assert git(b,'rev-parse',rev+'domains.txt')==jobs[0][-1]['files']['domains.txt']['gitBlob']
assert git('tsp-build','rev-parse','05806416:main.py')==jobs[1][-1]['files']['main.py']['gitBlob']
import sys
groups={'fixed':[f'synthetic{i:02}' for i in range(1,11)]+['ex1-brief','ex2-edges','p1-practice','large-0','loose-0','mixed-0','pairs-0'],'boundary':[f'single{i}' for i in range(8)]+['special','transpose'],'holdout':['large','loose','pairs']}
results=dict(blind=[git('kenkencage-blind-20261227/repo','rev-parse','fddc499f'),git('tsp-build','rev-parse','05806416')],source=rev,initialMiB=1880)
for group,names in groups.items():
 rows=[]
 for name in names:
  ram=gate()
  folder=w/'cases'/name/'input'
  folder.mkdir(parents=True,exist_ok=True)
  def blob(ext):return s.check_output(['git','-C',b,'show',rev+'cases/'+name+ext])
  data=blob('.in')
  expected=blob('.out')
  (folder/(name+'.in')).write_bytes(data)
  bot=jobs[0][1]
  dest=folder.parent/'output'
  dest.mkdir(exist_ok=True)
  env=dict(os.environ,MAKEFUN_INPUT_DIR=str(folder),MAKEFUN_OUTPUT_DIR=str(dest),MAKEFUN_BOT_DIR=str(bot))
  s.check_call([sys.executable,'-P','-s',bot/'main.py'],env=env,cwd=dest,timeout=10)
  actual=(dest/(name+'.out')).read_bytes()
  assert actual==expected,name
  rows.append(dict(name=name,count=len(actual.splitlines()),input=hashlib.sha256(data).hexdigest(),output=hashlib.sha256(actual).hexdigest(),ramMiB=ram))
 results[group]=rows
 print(group,sum(i['count'] for i in rows),flush=True)
(out/'cases.json').write_text(json.dumps(results,indent=2))

