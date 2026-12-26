import ctypes as c, subprocess as s, json, hashlib, os, sys, time
from pathlib import Path
k=c.windll.kernel32
assert k.SetProcessAffinityMask(c.c_void_p(-1),8)
def gate():
    b=(c.c_ulonglong*8)()
    b[0]=64
    while True:
        assert k.GlobalMemoryStatusEx(b)
        if b[2]>=1536*2**20:
            print('Available MiB',b[2]//2**20,flush=True)
            return
        time.sleep(4)
w=Path(__file__).resolve().parent
bot=w.parent/'kt-freeze-final/tsp'
kit=w.parent/'tsp-astra-20261226/kit'
z=json.loads((w/'evidence/tsp.json').read_text())
def git(*args):return s.check_output(['git','-C',bot,*args]).decode().strip()
assert git('rev-parse','HEAD')==z['commit'] and not git('status','--porcelain')
for f,v in z['files'].items():assert hashlib.sha256((bot/f).read_bytes()).hexdigest()==v['sha256']
for f,h in z['kit'].items():assert hashlib.sha256((kit/f).read_bytes()).hexdigest()==h
assert len(list((kit/'examples/input').glob('*.in')))==2
gate()
s.check_call([sys.executable,'-E','-B',bot/'verify.py',kit/'examples'],cwd=bot)
gate()
env=dict(os.environ,TEMP=str(w),TMP=str(w),UV_THREADPOOL_SIZE='1',NODE_OPTIONS='--v8-pool-size=1',PATH=str(kit.parent/'bin')+';'+os.environ['PATH'])
j=json.loads(s.check_output(['node','cli/makefun.mjs','grade-local','--kit','.','--bot',bot,'--commit',z['commit'],'--driver','process','--json'],cwd=kit,env=env))
scores=j['result']['performance']['scores']
print(scores)
assert j['valid'] and j['l1']['reproduced'] and j['bot']['commit']==z['commit'] and not j['bot']['dirty'] and scores==z['scores']
print('PASS')
