from pathlib import Path
import os,json,hashlib
for title in ('kenkencage','tsp'):
 d=json.loads(Path('five-provenance-20261227/repo/evidence/'+title+'.json').read_bytes())
 result={}
 for role,v in d['nativeLocatorsOnly'].items():
  n=v['nativeFile']
  p=Path(os.environ['CODEX_HOME'])/'sessions'/n[8:18].replace('-','/')/n
  assert hashlib.sha256(p.read_bytes()).hexdigest()==v['sha256']
  z=result[role]=dict(file=n,dispatch=v['workerBriefDispatchIds'],run=v['orcaRun'],agents=[],worker=[],usage=0)
  for i,line in enumerate(p.open(encoding='utf8'),1):
   a=json.loads(line); b=a['payload']
   if a['type']=='session_meta':
    z['baseChars']=len((b.get('base_instructions') or {}).get('text',''))
    z['parent']=b.get('parent_thread_id')
   if a['type']=='response_item' and b.get('role')=='user':
    if 'AGENTS.md' in line:z['agents'].append(i)
    if z['dispatch'][0] in line:z['worker'].append(i)
   if b.get('type')=='token_count' and b.get('info'):z['usage']+=1
  print(title,role,z['baseChars'],z['agents'],z['worker'],z['usage'])
 Path('kt-prov/evidence2/'+title+'-context.json').write_text(json.dumps(result,indent=2))
