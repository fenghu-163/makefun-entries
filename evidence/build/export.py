from gate import gate
from pathlib import Path
import subprocess,json,hashlib
gate('export')
f=Path('repo/evidence/build-orca.json')
with f.open('wb') as out:
 subprocess.run(['orca','agent','read','orca_session_id:a65ff8d3-6433-460b-b5f2-4b96480ee6e5','--limit','100','--json'],stdout=out,check=True)
o=json.loads(f.read_bytes())
print(o['ok'],o['result'].keys(),o['result'].get('limited'),f.stat().st_size,hashlib.sha256(f.read_bytes()).hexdigest())
