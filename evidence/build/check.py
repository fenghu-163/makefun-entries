from common import *
tag=sys.argv[1]
path=D/'entry/main.py'
code=path.read_text()
assert not subprocess.check_output(['git','status','--porcelain'],cwd=path.parent)
assert code==(D/(tag+'.py')).read_text()
gate()
verify(path)
gate()
cross=Path('cross.py').read_text().replace("Path('entry/main.py').read_text()","code").replace("assert 'if size > 1000 and' in code","assert code.count('if size > 1000')==1").replace('if size > 1000 and','if size > 1000').replace('if False and','if False').replace('if ans is None:', 'if ans is not None: assert ans==oracle(rows)\n    if ans is None:')
exec(cross,dict(code=code))
gate()
prefix=D/('grade'+tag)
subprocess.run([sys.executable,'-B','isolate.py',str(prefix),'grade-local','--kit','.','--bot',str(path.parent),'--driver','process','--json'],check=True)
j=json.loads(prefix.with_suffix('.json').read_bytes())
assert j['bot']['commit']==subprocess.check_output(['git','rev-parse','HEAD'],cwd=path.parent,text=True).strip()
print(j.keys(),j.get('score'),j.get('l1',{}).get('reproduced'))
