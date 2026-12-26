from pathlib import Path
import json,hashlib,shutil,sys,subprocess
from gate import gate
from statistics import median
gate('stage')
ev=Path('repo/evidence')
build=ev/'build'
blind=ev/'blind'
for d in [build,blind]:d.mkdir(exist_ok=True)
m=sys.argv[1]
for pattern in ['*.py','*.diff','*.json','*.log','ram.txt']:
 for f in Path('.').glob(pattern):
  if f.name not in ('entry.json','base.json','next.py.log'):shutil.copyfile(f,build/f.name)
for name in ('entry','base'):
 o=json.loads(Path(name+'.json').read_bytes())
 print(name,o['bot']['commit'],o['result_sha256'],o['result']['performance'])
for n in ['V','A','B','C','AB']:
 b=Path(n+'.py').read_bytes()
 print(n,len(b),hashlib.sha256(b).hexdigest())
 if n=='V':continue
 rows=json.loads(Path('warm'+n+'.json').read_text())
 print(n,'wall',*[median(r[k][1] for r in rows) for k in ['V',n]])
for n,d in [('V','B'),(m,'A')]:shutil.copyfile(n+'.py',blind/(d+'.py'))
for f in ['orig.json','held.json','verify.py']:shutil.copyfile(f,blind/f)
for f in ['warm'+m+'.json','hold'+m+'.json']:
 rows=json.loads(Path(f).read_text())
 (blind/('warm.json' if f.startswith('warm') else 'hold.json')).write_text(json.dumps([{('B' if k=='V' else 'A'):v for k,v in r.items()} for r in rows]))
for f in Path('.').glob('cold*.json'):shutil.copyfile(f,blind/f)
(ev/'mapping.txt').write_text('A = '+m+' trial, B = V2. Cold indices 0 B, 1 A, 2 empty.\n')
(blind/'README.md').write_text('Independent comparison of two B3/S23 implementations. Run python -P -s verify.py A.py B.py. orig and held map case IDs to exact output and input SHA256. warm has eight alternating pairs, each value [CPU ms, wall ms] per ten-case suite averaged over eight consecutive runs. hold has six alternating pairs with per-case times in the same units (short CPU readings are quantized). Cold records if present are [round, case, index, wall ms, CPU ms, peak working set bytes]. Indices 0 B, 1 A, 2 empty. Rounds -2 and -1 qualification, 0 warmup, 1-5 heat, 1-8 combined. Windows CPU tick 15.625 ms.\n')
