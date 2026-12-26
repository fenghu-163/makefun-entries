from runpy import run_path
from pathlib import Path
import json,subprocess as s,os,ctypes as c
agents=json.loads(s.check_output(['orca','agent','list','--json']))['result']['agents']
print([(a['orcaSessionId'],a['title']) for a in agents if '2357' in str(a) or '01a2b42f' in str(a) or 'e3c766f3' in str(a)])
assert c.windll.kernel32.SetProcessAffinityMask(c.c_void_p(-1),8)
for t in ['kenkencage','tsp']:
 w=Path('kt-local').resolve();e=Path('kt-prov/evidence')
 d=json.loads(Path(f'five-provenance-20261227/repo/evidence/{t}.json').read_bytes())
 args=[]
 for v in d['nativeLocatorsOnly'].values():
  n=v['nativeFile'];args+=['--session',Path(os.environ['CODEX_HOME'])/'sessions'/n[8:18].replace('-','/')/n]
 b=(c.c_ulonglong*8)();b[0]=64
 assert c.windll.kernel32.GlobalMemoryStatusEx(b) and b[2]>1536*2**20
 p=s.run(['node','cli/makefun.mjs','bundle','--repo',w/t,'--no-discover','--prompt-origin','other','--prompt-via','Orca orchestration worker dispatch','--dry-run','--json',*args],cwd=d['kit']['folder'],capture_output=True,env=dict(os.environ,TEMP=str(w),TMP=str(w)))
 print(t,p.returncode,p.stderr[:250],len(p.stdout))
 (w/(t+'-via.out')).write_bytes(p.stdout)
 (e/(t+'-via.err')).write_bytes(p.stderr)
 for suffix in ['grade-local.out','check.out','bundle.err']:
  name=t+'-'+suffix;(e/name).write_bytes((w/name).read_bytes())
