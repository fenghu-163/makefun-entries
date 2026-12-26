import subprocess,sys,json,time
from pathlib import Path
from statistics import median
while not Path('warmAB.json').exists() or len(json.loads(Path('warmAB.json').read_text()))<8:
 time.sleep(3)
for n in ['A','C','AB']:
 rows=json.loads(Path('warm'+n+'.json').read_text())
 gains=[1-x[n][0]/x['V'][0] for x in rows]
 if median(gains)>=.02 and sum(g>0 for g in gains)>=7:
  with open('held'+n+'.log','w') as f:subprocess.run([sys.executable,'heldbench.py',n],stdout=f,check=True)
subprocess.run([sys.executable,'grade.py'],check=True)
