"""Offline check using the public kit's unmodified scorer and original case IDs."""
import json
import os
import subprocess
import sys
import time
import check as c

c.prepare()
kit = next((c.SRC / 'local').glob('*-kit')).resolve()
base = c.WORK.resolve() / str(time.time_ns())
scorer = kit / 'program/scorer/main.ts'
result = {'kit_files': {p.name: c.sha(p.read_bytes()) for p in
                       (scorer, scorer.with_name('judge.ts'), kit / 'examples/reference/manifest.json')}}
for v in 'AB':
    root = base / v
    output = root / 'answers'
    output.mkdir(parents=True)
    for name in c.PUBLIC:
        inp, ref = c.paths(name)
        source = root / name
        source.mkdir()
        (source / inp.name).write_bytes(inp.read_bytes())
        for run in range(2):
            c.guard(True)
            dest = root / f'{name}-{run}'
            dest.mkdir()
            bot = (c.WORK / v).resolve()
            env = dict(os.environ, MAKEFUN_INPUT_DIR=str(source), MAKEFUN_OUTPUT_DIR=str(dest),
                       MAKEFUN_BOT_DIR=str(bot))
            subprocess.run([sys.executable, '-P', '-s', bot / 'main.py'], cwd=root,
                           env=env, check=True, timeout=1.5)
            assert list(dest.iterdir()) == [dest / ref.name]
            assert (dest / ref.name).read_bytes() == ref.read_bytes()
        (output / ref.name).write_bytes((dest / ref.name).read_bytes())
    c.guard(True)
    env = dict(os.environ, UV_THREADPOOL_SIZE='1', MAKEFUN_OUTPUT_DIR=str(output),
               MAKEFUN_REFERENCE_DIR=str(kit / 'examples/reference'), MAKEFUN_SCORES_DIR=str(root))
    subprocess.run(['node', '--v8-pool-size=1', scorer], env=env, cwd=root, check=True)
    result[v] = json.loads((root / 'scores.json').read_text())
    print(v, result[v])
result['low_mib'] = c.LOW
(c.DATA / 'scores.json').write_text(json.dumps(result, indent=1) + '\n')
