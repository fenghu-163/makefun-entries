"""Run one local paired heat at a time. Windows CPython 3.13, one logical CPU."""
import csv
import ctypes as ct
from io import BytesIO
import json
import os
import subprocess
import sys
import time
import check as c

ORDERS = ('ANB', 'BNA', 'NAB', 'NBA', 'ABN', 'BAN')


def cold(who, root, dest, expected):
    script = (c.WORK / who / 'main.py').resolve()
    dest.mkdir()
    env = dict(os.environ, MAKEFUN_BOT_DIR=str(script.parent),
               MAKEFUN_INPUT_DIR=str(root), MAKEFUN_OUTPUT_DIR=str(dest))
    user, kernel, birth, end = [ct.c_uint64() for _ in range(4)]
    start = time.perf_counter_ns()
    with subprocess.Popen([sys.executable, '-P', '-s', script], cwd=dest.parent,
                          env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE) as child:
        out, err = child.communicate(timeout=5)
        wall = time.perf_counter_ns() - start
        assert child.returncode == 0 and not out and not err, (who, err)
        assert ct.windll.kernel32.GetProcessTimes(ct.c_void_p(int(child._handle)),
            ct.byref(birth), ct.byref(end), ct.byref(kernel), ct.byref(user))
    if who == 'N':
        assert not list(dest.iterdir())
    else:
        assert list(dest.iterdir()) == [dest / 'case.out']
        assert (dest / 'case.out').read_bytes() == expected
    return (user.value + kernel.value) * 100, wall


def warm(solve, raw, expected, loops):
    t = time.perf_counter_ns()
    k = time.process_time_ns()
    for _ in range(loops):
        answer = ('\n'.join(map(str, solve(BytesIO(raw)))) + '\n').encode()
        assert answer == expected
    return time.process_time_ns() - k, time.perf_counter_ns() - t


def run(key, heat):
    solvers = dict(zip('AB', c.prepare()))
    (c.WORK / 'N').mkdir(exist_ok=True)
    (c.WORK / 'N/main.py').write_bytes(b'pass\n')
    files = json.loads((c.DATA / f'{key}.json').read_text())['files']
    base = c.WORK.resolve() / str(time.time_ns())
    log = c.DATA / f'{key}-{heat}.csv'
    with log.open('x', newline='') as f:
        record = csv.writer(f, lineterminator='\n')
        record.writerow('case round mode order candidate loops cpu_ns wall_ns free_mib'.split())
        for i, item in enumerate(files if heat % 2 else reversed(files)):
            name = item['file']
            c.guard(True)
            raw, expected = [x.read_bytes() for x in c.paths(name)]
            assert c.sha(raw) == item['input_sha256'] and c.sha(expected) == item['output_sha256']
            root = base / name
            source = root / 'input'
            source.mkdir(parents=True)
            (source / 'case.in').write_bytes(raw)
            loops = 512 if name.startswith('ex') else 2
            phases = ('warm', 'cold') if (i + heat) % 2 else ('cold', 'warm')
            for mode in phases:
                for r in range(6):
                    order = ORDERS[(r + 2*i + heat - 1) % 6]
                    if mode == 'warm':
                        order = order.replace('N', '')
                    for who in order:
                        free = c.guard(mode == 'cold')
                        if mode == 'cold':
                            cpu, wall = cold(who, source, root / f'{who}{r}', expected)
                            n = 1
                        else:
                            cpu, wall = warm(solvers[who], raw, expected, loops)
                            n = loops
                        record.writerow((name, r, mode, order, who, n, cpu, wall, free))
                    f.flush()
            print(name, heat, 'verified; minimum RAM MiB', c.LOW, flush=True)


if __name__ == '__main__':
    for task in sys.argv[1:]:
        key, heat = task.split('-')
        run(key, int(heat))
