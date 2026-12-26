from common import *
for tag in sys.argv[1:]:
 j=json.loads((D/('grade'+tag+'.json')).read_bytes())
 s=j['result']['performance']['scores']
 assert j['valid'] and j['l1']['reproduced'] and s['score']==100 and s['tests_passed']==s['tests_total']==3
 assert subprocess.check_output(['git','show',j['bot']['commit']+':main.py'],cwd=D/'entry')==(D/(tag+'.py')).read_bytes()
 print(tag,j['bot']['commit'],s)
