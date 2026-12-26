"""Host only. Never ship this driver."""
import os, sys, time, subprocess, ctypes as ct
from pathlib import Path
from ctypes import wintypes
root=Path(__file__).resolve().parent
os.chdir(root)
k=ct.windll.kernel32
assert k.SetProcessAffinityMask(wintypes.HANDLE(-1),ct.c_size_t(8))
def ram():
    b=(ct.c_uint64*8)()
    b[0]=64
    assert k.GlobalMemoryStatusEx(ct.byref(b))
    return b[2]/2**30
def gate(g=1.5):
    t=time.monotonic()
    while ram()<g:
        pass
        time.sleep(3)
safe={'SYSTEMROOT','WINDIR','COMSPEC','SYSTEMDRIVE','PATH','PATHEXT','PROCESSOR_ARCHITECTURE','PROGRAMFILES','PROGRAMFILES(X86)'}
env={a:b for a,b in os.environ.items() if a.upper() in safe}
home=root/'local-home'
env.update(HOME=str(home),USERPROFILE=str(home),APPDATA=str(home/'appdata'),
           LOCALAPPDATA=str(home/'local'),CODEX_HOME=str(home/'codex'),
           TEMP=str(root/'scratch'),TMP=str(root/'scratch'),GIT_TERMINAL_PROMPT='0',
           UV_THREADPOOL_SIZE='1',NODE_OPTIONS='--v8-pool-size=1',
           PATH=str(root.parent/'kenkencage-astra-20261226'/'bin')+os.pathsep+env['PATH'])
if __name__=="__main__":
    name,op,*args=sys.argv[1:]
    assert op in ('grade-local','check','bundle')
    gate()
    print('available GiB',round(ram(),3),flush=True)
    p=subprocess.run(['node','cli/makefun.mjs',op,*args],cwd='kit',env=env,
                     stdin=subprocess.DEVNULL,capture_output=True)
    (root/(name+'.json')).write_bytes(p.stdout)
    (root/(name+'.err')).write_bytes(p.stderr)
    print(name,'exit',p.returncode,len(p.stdout),len(p.stderr),flush=True)
    print(p.stdout[:390].decode(errors='replace'),p.stderr[:450].decode(errors='replace'))
    sys.exit(p.returncode)

