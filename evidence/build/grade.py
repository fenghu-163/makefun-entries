from cold import *
kit=root.parent/'gameoflife-astra-20261226'/'kit'
gate('grade')
for f in json.loads((kit/'kit.json').read_bytes())['files']:
 b=(kit/f['path']).read_bytes()
 assert len(b)==f['size'] and hashlib.sha256(b).hexdigest()==f['sha256']
print('kit verified')
for d in ('base','entry'):
 git=lambda *args:subprocess.check_output(['git','-C',d,*args]).decode().strip()
 assert not git('status','--porcelain')
 print(d,git('ls-tree','-rl','HEAD'))
 for n,ans in [('ex1-brief',b'3 9000036\n'),('p1-practice',b'508 15006063682\n')]:
  for j in range(2):
   folder=root/'scratch'/str(time.time_ns())
   folder.mkdir()
   (folder/((n if not j else 'xyz')+'.in')).write_bytes((kit/'examples'/'input'/(n+'.in')).read_bytes())
   print(n,j,launch(root/d/'main.py',folder,ans))
 env={k:v for k,v in os.environ.items() if k.upper() in 'WINDIR SYSTEMROOT PATH PATHEXT COMSPEC PROGRAMFILES PROGRAMFILES(X86) ALLUSERSPROFILE SYSTEMDRIVE NUMBER_OF_PROCESSORS PROCESSOR_ARCHITECTURE PYTHONUTF8 PYTHONDONTWRITEBYTECODE LANG OS PUBLIC PROGRAMDATA TEMP TMP'.split()}
 home=root/'scratch'/'home';home.mkdir(exist_ok=True)
 env.update(HOME=str(home),USERPROFILE=str(home),APPDATA=str(home),LOCALAPPDATA=str(home),UV_THREADPOOL_SIZE='1',GIT_CONFIG_NOSYSTEM='1',GIT_CONFIG_GLOBAL=os.devnull)
 r=subprocess.run(['node','--v8-pool-size=1',kit/'cli/makefun.mjs','grade-local','--kit',kit,'--bot',root/d,'--driver','process','--json'],capture_output=True,env=env)
 Path(d+'.json').write_bytes(r.stdout)
 print(r.returncode,r.stderr[:300])
 o=json.loads(r.stdout);p=o['result']['performance']
 print(o['bot'],p,o['l1'],o['result_sha256'])
 assert o['bot']['commit']==git('rev-parse','HEAD') and not o['bot']['dirty'] and o['valid'] and p['passed'] and p['scores']['score']==100 and p['scores']['tests_passed']==2 and o['l1']['reproduced']
