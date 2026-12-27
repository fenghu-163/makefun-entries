"""Local single-core benchmark. No harness or instrumentation in the candidate repos."""
import csv
import ctypes as ct
import gc
from hashlib import sha1, sha256
from itertools import permutations
import json
import os
import random
import subprocess
import sys
import time

import audit
from audit import HERE, K, KIT, OUT, PINS, PRIOR, ROOT, SELF, WORK, gate, ram, save


def prepare():
    source = ROOT / 'weightedtile-blind2-20261227/evidence'
    data = (source / 'oracle.json').read_bytes()
    assert sha256(data).hexdigest() == '56039024b9243b33587c4516a31b8c6ad32ab7b9f6e6dcced7ae2a35bbc2546c'
    oracle = json.loads(data)
    assert len(oracle) == 29 and sum(map(len, oracle.values())) == 741
    assert audit.git(source, 'hash-object', '--no-filters', 'blobs.json') == 'f5a64e0ba4f1496c599ac3efad4435e92bb78236'
    blobs = json.loads((source / 'blobs.json').read_bytes())
    for key, answers in oracle.items():
        name = key.split('_', 1)[1]
        file, = (PRIOR / key).iterdir()
        data = file.read_bytes()
        assert file.name == name+'.in'
        assert sha1(b'blob %d\0' % len(data) + data).hexdigest() == blobs['blind/'+key+'/'+file.name]
        if key.startswith('public_'):
            assert data == (KIT / 'examples/input' / file.name).read_bytes()
            assert encoded(answers) == (KIT / 'examples/reference' / (name+'.out')).read_bytes()
    paths = {name: audit.check(name) for name in PINS}
    paths['null'] = PRIOR / 'N'
    assert (paths['null'] / 'main.py').read_bytes().strip() == b'pass'
    (WORK / 'out').mkdir(exist_ok=True)
    return oracle, paths


def encoded(answers):
    return b''.join(b'%d\n' % x for x in answers)


def read_batch(key, answers):
    file, = (PRIOR / key).iterdir()
    it = iter(map(int, file.read_bytes().split()))
    assert next(it) == len(answers)
    for answer in answers:
        w = next(it)
        yield w, [next(it) for _ in range(w*w)], [0] + [next(it) for _ in range(w*w-1)], answer
    assert next(it, None) is None


def counters(handle):
    clocks, cycles = (ct.c_uint64 * 4)(), ct.c_uint64()
    assert K.GetProcessTimes(handle, *(ct.byref(clocks, i*8) for i in range(4)))
    assert K.QueryProcessCycleTime(handle, ct.byref(cycles))
    return clocks[2]+clocks[3], cycles.value


def warm(oracle, paths, writer, rng):
    solvers = {}
    gc.disable()
    for name in PINS:
        source = paths[name] / 'main.py'
        env = dict(__name__='benchmark')
        exec(compile(source.read_bytes(), str(source), 'exec'), env)
        solvers[name] = env['solve']
    sets = {key: list(read_batch(key, answers)) for key, answers in oracle.items()}
    orders = list(permutations(PINS))
    rng.shuffle(orders)
    for r, order in enumerate([tuple(PINS), *orders]):
        gate('warm ' + str(r))
        for key in rng.sample(list(oracle), len(oracle)):
            for name in order:
                available = gate()
                batch = sets[key]
                solve = solvers[name]
                cpu, cyc = counters(SELF)
                t = time.perf_counter_ns()
                for k, board, weights, result in batch:
                    assert solve(k, board, weights) == result, (name, key, board)
                elapsed = time.perf_counter_ns() - t
                end, ticks = counters(SELF)
                writer.writerow([0, r, key, name, end-cpu, ticks-cyc, elapsed, 0, available])


def process(key, answers, name, path):
    dest = WORK / 'out' / (key.split('_', 1)[1]+'.out')
    dest.write_bytes(b'unwritten')
    env = dict(os.environ, MAKEFUN_INPUT_DIR=str(PRIOR / key), MAKEFUN_OUTPUT_DIR=str(dest.parent),
               MAKEFUN_BOT_DIR=str(path))
    cmd = [sys.executable, '-P', '-s', str(path / 'main.py')]
    available = gate()
    t = time.perf_counter_ns()
    with subprocess.Popen(cmd, cwd=WORK, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                          stderr=subprocess.STDOUT) as p:
        msg = p.communicate(timeout=5)[0]
        elapsed = time.perf_counter_ns() - t
        assert not msg and p.returncode == 0, (key, name, msg)
        handle = ct.c_void_p(int(p._handle))
        cpu, cycles = counters(handle)
        info = (ct.c_uint64 * 10)()
        assert K.K32GetProcessMemoryInfo(handle, info, ct.sizeof(info))
    assert dest.read_bytes() == (b'unwritten' if name == 'null' else encoded(answers)), (key, name)
    assert elapsed < 1_500_000_000, (name, key, elapsed)
    return cpu, cycles, elapsed, info[1], available


def cold(oracle, paths, writer, rng):
    # Four blocks of six rounds. Within each file all 24 orders occur once.
    orders = list(permutations(paths))
    plan = {key: rng.sample(orders, len(orders)) for key in oracle}
    for block in range(5):
        for r in range(6 if block else 2):
            gate(f'cold {block}.{r}')
            for key in rng.sample(list(oracle), len(oracle)):
                if block:
                    order = plan[key][(block-1)*6+r]
                else:
                    order = list(PINS)[::1 if r == 0 else -1]
                for name in order:
                    writer.writerow([block, r, key, name, *process(key, oracle[key], name, paths[name])])


def main(mode):
    first = gate('start ' + mode)
    oracle, paths = prepare()
    seed = 27261814
    with (OUT / (mode+'.csv')).open('x', newline='', buffering=1) as f:
        writer = csv.writer(f, lineterminator='\n')
        writer.writerow('block round file who cpu_100ns cycles wall_ns peak_bytes available_mib'.split())
        {'warm': warm, 'cold': cold}[mode](oracle, paths, writer, random.Random(seed))
    last = ram()
    stats = dict(start=first, minimum=audit.low, end=last, python=sys.version, seed=seed,
                 mask=8, source=PINS, files=len(oracle), puzzles=sum(map(len, oracle.values())))
    print(stats, flush=True)
    save(OUT / (mode+'.json'), stats)


if __name__ == '__main__':
    main(sys.argv[1])
