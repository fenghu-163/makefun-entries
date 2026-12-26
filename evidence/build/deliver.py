exec(open('common.py').read())
import shutil
dest=P('repo/evidence')
out=dest/'build';blind=dest/'blind'
for d in (out,blind):d.mkdir(exist_ok=True)
for name in ['v2','entry']:
 for f in P(name).glob('*'):
  if f.is_file() and name=='v2':assert f.read_bytes()==P('repo',f.name).read_bytes()
for name in ['init.py','trial.py','common.py','debug.py','corpus.py','filter.py','cold.py','stress.py','final.py','local.py','stats.py','bench.py','verify.py','distribution.py','init.log','ram.log','final.log','freeze.json','v2grade.json','entrygrade.json','wall-v2-v3.json','edges.json','held.json','stats.json','stress.json']:
 shutil.copyfile(name,out/name)
for tag in 'A B BN C ABC'.split():
 for ext in ['py','json']:shutil.copyfile(tag+'.'+ext,out/(tag+'.'+ext))
for f in P().glob('*selection.json'):shutil.copyfile(f,out/f.name)
for src,name in [('v2/main.py','A.py'),('entry/main.py','B.py'),('entry/domains.txt','domains.txt'),('BNq.json','qualification.json'),('BNall.json','checks.json'),('stress.json','stress.json')]:
 shutil.copyfile(src,blind/name)
for i in range(10):shutil.copyfile('BNcold'+str(i)+'.json',blind/('block'+str(i)+'.json'))
for d in ['extra','hold','edge','kit/examples']:
 for name,(b,r) in cases(d).items():
  for ext,data in [('in',b),('out',r)]:
   p=blind/'cases'/(name+'.'+ext);p.parent.mkdir(exist_ok=True);p.write_bytes(data)
( blind/'warm.json').write_text(json.dumps(json.load(open('BN.json'))[4:6]))
(dest/'mapping.txt').write_text('A bee1beb4c494e91fabc2ce72e294e4d103a35bd1\nB 5dbb7e493063e9f7e5fa08bb61a157bfbe792e64 (BN)\n')
(blind/'README.md').write_text("""A.py and B.py share domains.txt. Use Python 3.13 -P -s, MAKEFUN_INPUT_DIR and MAKEFUN_OUTPUT_DIR with one .in file at a time. All expected .out files are included.
Timing arm 0 = A, 1 = B, 2 = pass. Cold observations are [wall ms, child CPU ms, peak working set bytes]. Blocks contain start and end epoch seconds, repeats, and seven rounds in execution order. Exclude round zero. Each arm repeats synthetic01 through synthetic10 in order. Blocks 0 through 8 are paired blocks. Block 9 is sensitivity only. An incomplete initial attempt at block 8 stopped on a 856.6236 ms wall observation of unknown arm before saving the round. Block 8 was rerun in full.
Qualification has two rounds. Checks has five rounds by file, arms A then B. Files named pairs, large, loose without -0 are held out. Warm has repeat count and nine pairs. Warm and stress figures are [CPU ms, wall ms] per ten-file set or single stress file respectively.
""")
for tag in ('A','B','C','ABC'):shutil.copyfile(tag+'cold0.json',out/(tag+'cold0.json'))
for name in ('deliver.py','debug.log','filter.log'):shutil.copyfile(name,out/name)
gate()
with open(out/'orca.json','wb') as f:sp.run(['orca','agent','read','521ef8e1-139e-4bce-b298-de50a887e00b','--limit','100','--json'],stdout=f,check=True)
o=json.loads((out/'orca.json').read_bytes())
print(o['result'].keys(),digest((out/'orca.json').read_bytes()))
