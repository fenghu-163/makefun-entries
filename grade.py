from pathlib import Path
import subprocess,json,sys
root=Path(__file__).resolve().parent
old=root.parent/'weightedtile-build-20261227'
for name in ('base','test'):
    bot=root.parent/('weightedtile-build2-'+name)
    for i in range(2):
        label='build2'+name+str(i)
        subprocess.run([sys.executable,'-B',old/'local.py',label,'grade-local','--kit','.','--bot',bot,'--driver','process','--json'],check=True,stdout=subprocess.DEVNULL)
        raw=(old/(label+'.json')).read_bytes()
        (root/(label+'.json')).write_bytes(raw)
        a=json.loads(raw)
        assert a['valid'] and a['l1']['reproduced'] and not a['bot']['dirty']
        assert a['bot']['commit']==subprocess.check_output(['git','-C',bot,'rev-parse','HEAD']).decode().strip()
        for key,n in [('score',100),('passed',1),('tests_passed',2),('tests_total',2)]:
            assert '"'+key+'": '+str(n) in json.dumps(a['result'])
        print(label,a['bot']['commit'],a['result'].get('metrics'))
