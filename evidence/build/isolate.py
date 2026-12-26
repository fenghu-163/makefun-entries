"""Run offline kit commands with a project-local home, temporary directory and interpreter."""
from bench import pin
import os
from pathlib import Path
import subprocess,sys

pin()
base = Path.cwd()
env = {k: v for k,v in os.environ.items()
       if k.upper() in {'PATH','PATHEXT','SYSTEMROOT','WINDIR','COMSPEC','NUMBER_OF_PROCESSORS',
                        'PROCESSOR_ARCHITECTURE','PROGRAMFILES','PROGRAMFILES(X86)','SYSTEMDRIVE'}}
home = base / 'sandbox-home'
home.mkdir(exist_ok=True)
env.update(HOME=str(home),USERPROFILE=str(home),CODEX_HOME=str(home/'codex'),
           APPDATA=str(home/'appdata'),LOCALAPPDATA=str(home/'local'),
           TEMP=str(base/'scratch'),TMP=str(base/'scratch'),
           PATH=str(base/'bin') + os.pathsep + env['PATH'], GIT_TERMINAL_PROMPT='0',
           UV_THREADPOOL_SIZE='1', NODE_OPTIONS='--v8-pool-size=1')
name, *args = sys.argv[1:]
result = subprocess.run(['node','cli/makefun.mjs',*args],env=env,cwd='kit',
                         capture_output=True,stdin=subprocess.DEVNULL)
Path(name+'.json').write_bytes(result.stdout)
Path(name+'.err').write_bytes(result.stderr)
print('exit',result.returncode,'stdout',len(result.stdout),'stderr',len(result.stderr))
print(result.stderr.decode(errors='replace')[:400])
sys.exit(result.returncode)
