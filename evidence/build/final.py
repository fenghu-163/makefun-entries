exec(open('common.py').read())
for folder in ['edge','hold']:
 assert validate(cases(folder),solve)==validate(cases(folder),base)
assert validate(fixed,base)==json.load(open('freeze.json'))[-1]
for d in ['v2','entry']:
 run('local.py',d+'grade','grade-local','--kit','.','--bot',str(P(d).resolve()),'--driver','process','--json')
 a=json.load(open(d+'grade.json'))
 assert a['bot']['commit']==sp.check_output(['git','-C',d,'rev-parse','HEAD']).decode().strip()
 assert not a['bot']['dirty'] and a['valid'] and a['l1']['reproduced']
 for key,n in [('score',100),('passed',1),('tests_passed',3),('tests_total',3)]:assert '"'+key+'": '+str(n) in json.dumps(a['result'])
run('bench.py','wall-v2-v3','9','5','v2','entry')
run('cold.py','BN')
