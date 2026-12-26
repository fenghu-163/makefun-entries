"""Single-threaded Windows process measurements. Review harness only."""
import csv
import ctypes as ct
import datetime
import itertools
import json
import os
from pathlib import Path
import platform
import random
import subprocess as sp
import sys
import time

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from check import CPU, K32, W, EV, botenv, digest, load, room, stage, save


class Counters(ct.Structure):
    _fields_ = [('size', ct.c_ulong), ('faults', ct.c_ulong),
                ('peak', ct.c_size_t), ('rss', ct.c_size_t),
                ('other', ct.c_size_t * 6)]


def counters(handle):
    h = ct.c_void_p(handle)
    times = (ct.c_uint64 * 4)()
    cycles = ct.c_uint64()
    info = Counters()
    info.size = ct.sizeof(info)
    if not K32.GetProcessTimes(h, *(ct.byref(times, i*8) for i in range(4))):
        raise ct.WinError(ct.get_last_error())
    if not K32.QueryProcessCycleTime(h, ct.byref(cycles)):
        raise ct.WinError(ct.get_last_error())
    if not K32.K32GetProcessMemoryInfo(h, ct.byref(info), info.size):
        raise ct.WinError(ct.get_last_error())
    assert info.peak > 0 and cycles.value > 0
    return (times[2] + times[3])*100, cycles.value, info.peak, times[2]*100


def cold(tag, name, expected, run):
    path = W / tag
    src = W / 'input' / name
    out = W / 'output' / run / tag / name
    out.mkdir(exist_ok=False, parents=True)
    env = botenv() | dict(MAKEFUN_BOT_DIR=str(path), MAKEFUN_INPUT_DIR=str(src),
                          MAKEFUN_OUTPUT_DIR=str(out))
    argv = [sys.executable,'-P','-s',str(path / 'main.py')]
    t = time.perf_counter_ns()
    with sp.Popen(argv, cwd=W, env=env, stdin=sp.DEVNULL, stdout=sp.DEVNULL) as p:
        rc = p.wait(timeout=2.0)
        wall = time.perf_counter_ns()-t
        assert rc == 0, (run, tag, name, rc)
        cpu, cycles, peak, kernel = counters(int(p._handle))
    if tag != 'N':
        assert [f.name for f in out.iterdir()] == [name + '.out']
        assert (out / (name + '.out')).read_bytes() == expected, (run,tag,name)
    else:
        assert not any(out.iterdir())
    return cpu, wall, cycles, peak, kernel


def warm(solve, data, expected, reps):
    # No correctness checks or list building inside the timed calls beyond
    # collecting return values. N includes precisely the same loop.
    cpu = time.process_time_ns()
    t = time.perf_counter_ns()
    answers = [solve(data) for _ in range(reps)]
    wall = time.perf_counter_ns() - t
    cpu = time.process_time_ns() - cpu
    assert answers == [expected] * reps
    return cpu, wall, '', '', ''


def measure(mode, epoch):
    assert mode in ('cold', 'warm')
    hashes = stage()
    checks = json.loads((EV / 'checks.json').read_bytes())
    assert hashes == checks['hashes']
    cases = checks['cases']
    cache = {}
    for name, case in cases.items():
        room()
        src = W / 'input' / name
        assert [f.name for f in src.iterdir()] == [name + '.in']
        data = (src / (name + '.in')).read_bytes()
        assert digest(data) == case['sha']
        if mode == 'warm':
            cache[name] = data
    del data
    meta = dict(when=datetime.datetime.now().astimezone().isoformat(), epoch=epoch, cpu=CPU,
                version=sys.version, cpu_model=platform.processor(), platform=platform.platform(),
                binary=digest(Path(sys.executable).read_bytes()), available_mib=room(), hashes=hashes)
    save(mode + '-host.json', meta)
    orders = [''.join(t) for t in itertools.permutations('ABN')]
    rng = random.Random(172942)
    rng.shuffle(orders)
    if mode == 'cold':
        blocks, start, reps = 2, -2, 1
    else:
        blocks, start, reps = 1, 0, 4
        solvers = {tag:load(tag).solve for tag in 'AB'} | {'N':lambda data: None}
    with (EV / (mode + '.csv')).open('w', encoding='utf8', newline='') as f:
        writer = csv.writer(f, lineterminator='\n')
        writer.writerow(['block','round','position','tag','case','reps','cpu_ns','wall_ns',
                         'cycles','peak_bytes','kernel_ns','available_mib'])
        for block in range(1, blocks+1):
            for i in range(start,9):
                run = f'{epoch}-{block}-{i}'
                # Pair opposite orders every two rounds. In block 2 reverse
                # every triplet and the case order for its matching round.
                pair = (i-1)//2
                names = list(cases)
                random.Random(90341+pair).shuffle(names)
                if block == 2:
                    names.reverse()
                for name in names:
                    j = list(cases).index(name)
                    order = orders[(j+pair) % len(orders)] if i>0 else ('ABN' if i != -1 else 'BAN')
                    if (i>0 and i%2==0) ^ (block==2):
                        order = order[::-1]
                    if i<0:
                        order = order.replace('N','')
                    ans = cases[name]['expected'].encode()
                    for pos, tag in enumerate(order):
                        mib = room()
                        if mode == 'cold':
                            raw = cold(tag, name, ans, run)
                        else:
                            raw = warm(solvers[tag], cache[name], None if tag=='N' else ans, reps)
                        writer.writerow([block,i,pos,tag,name,reps,*raw,mib])
                f.flush()
                print(mode,block,i,'complete',room(),'MiB',flush=True)


if __name__ == '__main__':
    epoch = str(time.time_ns())
    for mode in sys.argv[1:]:
        measure(mode, epoch)

