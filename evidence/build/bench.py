"""Local timing and exact-byte oracle checks. Windows, single CPU."""
import ctypes
from ctypes import wintypes
import hashlib
import json
import os
from pathlib import Path
from statistics import median
import subprocess
import sys
import time

base = Path(__file__).resolve().parent
k32 = ctypes.windll.kernel32


def pin():
    mask = ctypes.c_size_t()
    full = ctypes.c_size_t()
    me = wintypes.HANDLE(-1)
    if not k32.GetProcessAffinityMask(me, ctypes.byref(mask), ctypes.byref(full)):
        raise ctypes.WinError()
    core = mask.value & -mask.value
    if not k32.SetProcessAffinityMask(me, ctypes.c_size_t(core)):
        raise ctypes.WinError()


def timing(p):
    spans = [ctypes.c_uint64() for i in range(4)]
    if not k32.GetProcessTimes(wintypes.HANDLE(int(p._handle)),
                                *(ctypes.byref(v) for v in spans)):
        raise ctypes.WinError()
    return sum(v.value for v in spans[2:]) / 10000


def trimmed(values):
    return round(sum(sorted(values)[1:-1]) / (len(values)-2), 4)


def bench(version, cases, rounds, cold):
    path = Path(version).resolve()
    data = path.read_bytes()
    ns = {'__name__': 'timed'}
    exec(compile(data, str(path), 'exec'), ns)
    print(version, hashlib.sha256(data).hexdigest(), sys.version.split()[0], flush=True)
    results = {}
    for case in cases:
        content = case.read_bytes()
        ref = (case.parent.parent / 'reference' / (case.stem + '.out')).read_bytes().rstrip() + b'\n'
        t = []
        for i in range(rounds+1):
            start = time.perf_counter_ns()
            answer = ns['solve'](content)
            t.append((time.perf_counter_ns()-start)/1e6)
            assert answer.encode() == ref, (case, answer, ref)
        details = dict(warm_ms=round(median(t[1:]), 4), samples=[round(x, 4) for x in t])
        if cold:
            src = base / 'scratch' / 'input'
            dst = base / 'scratch' / 'output'
            for folder in (src, dst):
                folder.mkdir(exist_ok=True)
            (src / 'probe.in').write_bytes(content)
            target = dst / 'probe.out'
            env = dict(os.environ, MAKEFUN_INPUT_DIR=str(src), MAKEFUN_OUTPUT_DIR=str(dst),
                       MAKEFUN_BOT_DIR=str(path.parent))
            wall, cpu = [], []
            for i in range(6):
                target.unlink(missing_ok=True)
                start = time.perf_counter_ns()
                with subprocess.Popen([sys.executable, '-P', '-s', str(path)], cwd=base / 'scratch',
                        env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                        stderr=subprocess.PIPE) as p:
                    out, err = p.communicate(timeout=2.0)
                    wall.append((time.perf_counter_ns()-start)/1e6)
                    cpu.append(timing(p))
                    assert not (p.returncode or out or err), (p.returncode, out, err)
                assert target.read_bytes() == ref
            details.update(wall_trim=trimmed(wall[1:]), cpu_trim=trimmed(cpu[1:]),
                           wall_ms=wall, cpu_ms=cpu)
        print(case.stem, {k:v for k,v in details.items() if not isinstance(v,list)}, flush=True)
        results[case.stem] = details
    return dict(python=sys.version, sha256=hashlib.sha256(data).hexdigest(), results=results)


if __name__ == '__main__':
    pin()
    version, dest, rounds, *folders = sys.argv[1:]
    cases = [p for folder in folders for p in sorted(Path(folder).glob('input/*.in'))]
    assert cases
    info = bench(version, cases, abs(int(rounds)), int(rounds)>0)
    Path(dest).write_text(json.dumps(info, indent=2) + '\n')
