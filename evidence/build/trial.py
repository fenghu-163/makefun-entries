exec(open('common.py').read())
from statistics import median
tag=sys.argv[1]
s=P('v2/main.py').read_text()
if 'A' in tag:
 s=s[:s.index('    forced = taken')]+s[s.index('    while domains:'):]
 s=s.replace('domains, taken,','domains, taken, forced,').replace('domains, used,','domains, used, occupied,').replace('new, taken | mask,','new, taken | mask, forced | mask,')
if 'B' in tag:
 s=s.replace('        changed = False\n','').replace('                changed = True\n','').replace('        domains = new\n','').replace('if not changed and unique & forced == unique:', 'domains = new\n        if unique == forced:')
if 'N' in tag:
 s=s.replace('singles = unique','singles = unique & ~forced').replace('required | (singles & possible)','singles & possible').replace('needed != required','needed').replace('needed == required','not needed')
if 'C' in tag:
 s=s.replace('            if m == 2:', '            bulk = m >= 4 and len(raw) > 280\n            if m == 2:').replace('if len(raw) > 280:', 'if bulk:').replace('            valid = [x','            if bulk:\n                valid = [x for x in masks if x.bit_count() == width]\n            else:\n                valid = [x')
path.write_bytes(s.encode())
sp.run(['git','-C','entry','commit','-qm',tag,'--','main.py'],check=True)
commit=sp.check_output(['git','-C','entry','rev-parse','HEAD']).decode().strip()
P(tag+'.py').write_bytes(path.read_bytes())
solve=runpy.run_path(str(path))['solve']
assert validate(fixed,solve)==json.load(open('freeze.json'))[-1]
run('verify.py','0') if False else runpy.run_path('verify.py')['public']()
def measure(fn,keys,r):
 gate()
 data=[fixed[i] for i in keys]
 t=time.perf_counter_ns();u=time.process_time_ns()
 for _ in range(r):
  for b,ref in data:assert fn(b)==ref
 return [(time.process_time_ns()-u)/1e6/r,(time.perf_counter_ns()-t)/1e6/r]
def pairs(keys,r,count):
 return [{str(j):measure([base,solve][j],keys,r) for j in (i%2,1-i%2)} for i in range(count)]
start=time.time()
for fn in base,solve:measure(fn,syn,1)
r=18
results=pairs(syn,r,9)
delta=[[x['0'][j]-x['1'][j] for x in results] for j in range(2)]
save(tag,[commit,digest(path.read_bytes()),start,time.time(),r,results,delta])
print(tag,commit,[(min(d),median(d),max(d)) for d in delta])
