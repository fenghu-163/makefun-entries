from pathlib import Path
import subprocess as sp,sys,os,hashlib,json,runpy,time,statistics,ctypes
root=Path.cwd()
P=root.parent/'tsp-astra-20261226'
sys.path.insert(0,str(P))
from local import pin
from cases import *
pin()
E=root/'evidence'/'build'
E.mkdir(exist_ok=True)
def gate():
 v=round(float(sp.check_output(['powershell','-NoProfile','-Command','(Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024'])),1)
 print('RAM',v,flush=True)
 assert v>=1536
def sha(b):return hashlib.sha256(b).hexdigest()
def src(k):return root/k/'main.py'
def load(k):return runpy.run_path(str(src(k)))
