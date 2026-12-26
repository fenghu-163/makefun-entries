"""Alternate V1/V2 in fresh processes, outside the repository, on one logical CPU."""
from pathlib import Path
import os, random, statistics, sys, time, subprocess, json
from datetime import datetime, timezone
from hashlib import sha256

root = Path(__file__).resolve().parent
examples = root/'kit/examples'
cases = [(p.stem,p.read_bytes(),(examples/'reference'/p.with_suffix('.out').name).read_bytes())
         for p in sorted((examples/'input').glob('*.in'))]
cases.append(('certified-500',Path('scratch/certified.in').read_bytes(),Path('scratch/certified.out').read_bytes()))
paths = [root/'v1',root/'entry']
src = root/'scratch/input'
dst = root/'scratch/output'
output = dst/'test.out'
src.mkdir(parents=True,exist_ok=True)
dst.mkdir(parents=True,exist_ok=True)
times = {name:[[],[]] for name,*_ in cases}
data = {'utc':datetime.now(timezone.utc).isoformat(), 'python':sys.version, 'times_ms':times,
        'sha256':[sha256((path/'main.py').read_bytes()).hexdigest() for path in paths]}
for j in range(10):
    random.Random(j).shuffle(cases)
    for name,case,answer in cases:
        (src/'test.in').write_bytes(case)
        for version in (j%2,1-j%2):
            output.unlink(missing_ok=True)
            path = paths[version]
            env = dict(os.environ, MAKEFUN_INPUT_DIR=str(src), MAKEFUN_OUTPUT_DIR=str(dst), MAKEFUN_BOT_DIR=str(path))
            cmd = [sys.executable,'-P','-s',str(path/'main.py')]
            start = time.perf_counter_ns()
            subprocess.run(cmd,check=True,timeout=2,env=env,cwd=root/'scratch')
            times[name][version].append(round((time.perf_counter_ns()-start)*1e-6,4))
            actual = output.read_bytes()
            assert actual==answer if name!='certified-500' else actual.split()==answer.split()
for name,(one,two) in times.items():
    print(name, 'v1 and v2 cold medians', statistics.median(one),statistics.median(two),'maxima', max(one),max(two))
Path('paired.json').write_text(json.dumps(data,indent=2))
