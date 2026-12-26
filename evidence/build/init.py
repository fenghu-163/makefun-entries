import ctypes as c,time,json,sys,subprocess as sp,os,runpy,platform
from pathlib import Path as P
from hashlib import sha256
k=c.windll.kernel32
k.GetCurrentProcess.restype=c.c_void_p
assert k.SetProcessAffinityMask(c.c_void_p(k.GetCurrentProcess()),8)
def gate():
 while True:
  a=(c.c_ulonglong*8)();a[0]=64
  assert k.GlobalMemoryStatusEx(a)
  m=a[2]>>20
  with open('ram.log','a') as f:print(time.time(),m,file=f)
  if m>=1536:return m
  time.sleep(10)
def digest(b):return sha256(b).hexdigest()
def run(*args,cwd='.'):
 gate()
 sp.run([sys.executable,'-B','-P','-s',*args],cwd=cwd,check=True)
if __name__=='__main__':
 P('rebuild').mkdir(exist_ok=True)
 run('../v2/build.py',cwd='rebuild')
 b=P('rebuild/domains.txt').read_bytes()
 assert b==P('v2/domains.txt').read_bytes()
 t=b.split();assert len(t)==2*len(set(t[::2]))==4332
 run('verify.py','64')
 run('distribution.py')
