"""Usage: python3.13 -P -s bench.py OUTPUT N_INPROC N_PROCESS v1 [entry ...]"""
from datetime import datetime, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import runpy
from statistics import median
import subprocess
import sys
from time import perf_counter_ns


def measured(fn, *args):
    start = perf_counter_ns()
    answer = fn(*args)
    return (perf_counter_ns() - start) / 1000000, answer


def stamp():
    return datetime.now(timezone.utc).isoformat()


output, warm, fresh, *versions = sys.argv[1:]
meta = dict(start=stamp(), python=sys.version, sources={}, cases={})
entries = {}
for v in versions:
    path = Path(v, 'main.py').absolute() if not v.endswith('.py') else Path(v).absolute()
    entries[v] = (path, runpy.run_path(str(path))['solve'])
    meta['sources'][v] = sha256(path.read_bytes()).hexdigest()
folder = Path('scratch/measure').absolute()
in_dir = folder / 'i'
out_dir = folder / 'o'
for d in (in_dir, out_dir):
    d.mkdir(exist_ok=True, parents=True)
env = dict(os.environ, MAKEFUN_INPUT_DIR=str(in_dir), MAKEFUN_OUTPUT_DIR=str(out_dir))
for root in (Path('kit/examples'), Path('extra')):
    for case in sorted((root / 'input').glob('*.in')):
        inp = case.read_bytes()
        expected = (root / 'reference' / (case.stem + '.out')).read_bytes()
        (in_dir / 'test.in').write_bytes(inp)
        actual = out_dir / 'test.out'
        records = dict(puzzles=int(inp.splitlines()[0]), input_hash=sha256(inp).hexdigest())
        meta['cases'][case.stem] = records
        for mode, count in (('solve_ms', int(warm)), ('process_ms', int(fresh))):
            if count == 0:
                continue
            runs = records[mode] = {v: [] for v in versions}
            for i in range(count + 1):
                for v in versions[i % len(versions):] + versions[:i % len(versions)]:
                    path, solve = entries[v]
                    if mode == 'solve_ms':
                        ms, result = measured(solve, inp)
                    else:
                        actual.unlink(missing_ok=True)
                        start = perf_counter_ns()
                        subprocess.run([sys.executable, '-P', '-s', str(path)], check=True,
                                       env=env, cwd=folder, stdin=subprocess.DEVNULL)
                        ms = (perf_counter_ns() - start) / 1000000
                        result = actual.read_bytes()
                    assert result == expected, (case, v, mode, i)
                    if i:
                        runs[v].append(ms)
            print(case.stem, mode, {v: round(median(ts), 4) for v, ts in runs.items()}, flush=True)
meta.update(end=stamp())
Path(output + '.json').write_text(json.dumps(meta, indent=2) + '\n', encoding='utf-8')
