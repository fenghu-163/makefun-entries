"""Extract grading fields. Raw grader logs remain in the local lab directory."""
from hashlib import sha256
import json
from pathlib import Path
import sys

here = Path(__file__).resolve().parent
lab = here.parent/'lab'
evidence = here/'evidence'
for label in 'ABCDEF':
    raw = (lab/('public'+label+'.out')).read_bytes()
    row = json.loads(raw)
    record = dict(raw_sha256=sha256(raw).hexdigest(),commit=row['bot']['commit'],
                  dirty=row['bot']['dirty'],valid=row['valid'],reproduced=row['l1']['reproduced'],
                  snapshot=row['bot']['snapshot_sha256'],scores=row['result']['performance']['scores'],
                  eligibility=row['result']['eligibility'],parts=row['breakdown']['parts'],
                  result_sha256=row['result_sha256'],examples=row['examples'],
                  driver=row['driver'],mismatches=row['mismatches'],python=sys.version)
    (evidence/('grade-'+label+'.json')).write_text(json.dumps(record,indent=2)+'\n',newline='\n')
