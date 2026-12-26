"""Time fresh process wall, and new code objects with empty caches in-process."""
import hashlib
import json
import os
from pathlib import Path
from statistics import median
from subprocess import run
import sys
from time import perf_counter_ns, process_time_ns
from datetime import datetime, timezone

root = Path(__file__).resolve().parent
examples = root/'kit/examples'
folder = root/sys.argv[1]
program = folder/'main.py'
loops = int(sys.argv[2])
cold = int(sys.argv[3])
results = dict(python=sys.version, utc=datetime.now(timezone.utc).isoformat(),
               sha256=hashlib.sha256(program.read_bytes()).hexdigest(), loops=loops, cold=cold)
src = root/'scratch'/'input'
dst = root/'scratch'/'output'
src.mkdir(exist_ok=True)
dst.mkdir(exist_ok=True)
env = dict(os.environ, MAKEFUN_INPUT_DIR=str(src), MAKEFUN_OUTPUT_DIR=str(dst), MAKEFUN_BOT_DIR=str(folder))
for case in sorted((examples/'input').glob('*.in')):
    data = case.read_bytes()
    target = (examples/'reference'/case.with_suffix('.out').name).read_bytes()
    code = program.read_bytes()
    path = src/'test.in'
    path.write_bytes(data)
    dest = dst/'test.out'
    elapsed = []
    for i in range(cold):
        dest.unlink(missing_ok=True)
        t = perf_counter_ns()
        run([sys.executable,'-P','-s',str(program)], cwd=root/'scratch', env=env, check=True, timeout=2)
        elapsed.append(round((perf_counter_ns()-t)/1e6,4))
        assert dest.read_bytes()==target
    times = []
    t_cpu = process_time_ns()
    for i in range(loops):
        scope = {'__name__':'bench', '__file__':str(program)}
        t = perf_counter_ns()
        exec(compile(code, str(program), 'exec'), scope)
        output = scope['batch'](data)
        times.append(round((perf_counter_ns()-t)/1e6,4))
        assert output == target
        scope.clear()
    cpu = (process_time_ns()-t_cpu)/1e6/loops
    results[case.stem] = dict(cold_ms=elapsed, compile_and_batch_ms=times, cpu_ms_mean=cpu)
    print(case.stem, 'cold median/max', median(elapsed) if elapsed else None, max(elapsed, default=None),
          'compile+solve median', median(times), 'cpu mean', round(cpu,4),flush=True)
print(results['sha256'])
(root/(sys.argv[4]+'.json')).write_text(json.dumps(results,indent=2))
