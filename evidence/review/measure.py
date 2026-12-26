"""Standalone Windows review driver. No build script or prior score is imported."""
import ctypes as C
import hashlib
import json
import os
from pathlib import Path
import platform
import random
import shutil
import subprocess as sp
import sys
import time

HERE = Path(__file__).resolve().parent
BLIND = HERE.parent / 'blind'
K = C.WinDLL('kernel32', use_last_error=True)
PS = C.WinDLL('psapi', use_last_error=True)
U64 = C.c_uint64
CPU = int(os.getenv('REVIEW_CPU', '26'))
MIB = 1 << 20
HASH = {
    'A': '7215325381b8ff7f1a3f7437601f2b85a1a93a7cff2e37be99a9a0fcc51bde8d',
    'B': 'c7dc5b012acd180c5e66d675ce66336babcfa2b016916f8b685f831266310af2',
    'null': '6a4e9caa42673f22ea9f64d4796bddc67ecadc5be103596970c2590090573478',
}
RAM = []
clock = time.perf_counter_ns


def checked(ok):
    if not ok:
        raise C.WinError(C.get_last_error())


def gate():
    m = (U64 * 8)(64)
    while True:
        checked(K.GlobalMemoryStatusEx(C.byref(m)))
        free = m[2] // MIB
        RAM.append(free)
        if free >= 1536:
            return free
        print('RAM pause', free, flush=True)
        time.sleep(10)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def save(path, result):
    path.write_text(json.dumps(result, indent=1, ensure_ascii=True) + '\n', encoding='ascii', newline='\n')


def load_inputs():
    cases = {k: v.encode() for k, v in json.loads((BLIND / 'cases.json').read_bytes()).items()}
    ans = {k: v.encode() for k, v in json.loads((BLIND / 'answers.json').read_bytes()).items()}
    assert len(cases) == 23 and cases.keys() == ans.keys()
    locked = json.loads((BLIND / 'locked.json').read_bytes())
    assert len(locked) == 30
    for k, v in locked.items():
        name, ext = k.rsplit('.', 1)
        assert sha((cases if ext == 'in' else ans)[name]) == v, k
    return cases, ans


def setup(scratch):
    assert sys.version_info[:2] == (3, 13) and sys.maxsize > 2**32 and __debug__
    checked(K.SetProcessAffinityMask(C.c_void_p(-1), C.c_size_t(1 << CPU)))
    gate()
    scratch.mkdir(parents=True, exist_ok=True)
    for key in ('TEMP', 'TMP', 'TMPDIR'):
        os.environ[key] = str(scratch)
    for tag, sig in HASH.items():
        folder = scratch / tag
        folder.mkdir(exist_ok=True)
        code = (BLIND / (tag + '.py')).read_bytes()
        assert sha(code) == sig
        (folder / 'main.py').write_bytes(code)
    cases, ans = load_inputs()
    for name, data in cases.items():
        src = scratch / 'input' / name
        src.mkdir(parents=True, exist_ok=True)
        (src / (name + '.in')).write_bytes(data)
        assert len(list(src.iterdir())) == 1
    return cases, ans


def meta():
    return dict(python=platform.python_version(), system=platform.platform(), cpu=CPU,
                lowest_available_MiB=min(RAM), gates=len(RAM), sources=HASH,
                corpus={f: sha((BLIND / f).read_bytes()) for f in ('cases.json', 'answers.json', 'locked.json')})


def read_child(p):
    handle = C.c_void_p(int(p._handle))
    ticks = [U64() for _ in range(4)]
    checked(K.GetProcessTimes(handle, *(C.byref(v) for v in ticks)))
    # PROCESS_MEMORY_COUNTERS (DWORD cb, DWORD PageFaultCount, 8 x SIZE_T).
    counters = (U64 * 9)()
    counters[0] = C.sizeof(counters)
    checked(PS.GetProcessMemoryInfo(handle, C.byref(counters), C.sizeof(counters)))
    assert counters[1] > 0
    return sum(t.value for t in ticks[2:]) / 10000, counters[1]


def run_file(scratch, tag, name, want, dst):
    bot = scratch / tag
    dst.mkdir(parents=True, exist_ok=True)
    file = dst / (name + '.out')
    # Every invocation gets a new output directory. A stale answer cannot pass.
    assert not file.exists() and not list(dst.iterdir()), dst
    env = dict(os.environ, MAKEFUN_BOT_DIR=str(bot), MAKEFUN_INPUT_DIR=str(scratch / 'input' / name),
               MAKEFUN_OUTPUT_DIR=str(dst))
    ram = gate()
    t = clock()
    with sp.Popen([sys.executable, '-P', '-s', str(bot / 'main.py')], cwd=scratch,
                  env=env, stdin=sp.DEVNULL, stdout=sp.DEVNULL, stderr=sp.PIPE) as p:
        err = p.stderr.read()
        p.wait()
        wall = (clock() - t) / 1e6
        cpu, peak = read_child(p)
        assert p.returncode == 0 and not err, (tag, name, p.returncode, err)
    assert wall < 2000 and list(dst.iterdir()) == [file] and file.read_bytes() == want, (dst, wall)
    return [cpu, round(wall, 5), peak, ram]


def cold(scratch, out, cases, ans):
    rng = random.Random(272612)
    for batch in range(8):
        result = []
        for r in range(9):
            group = {}
            for tag in rng.sample(list(HASH), 3):
                group[tag] = {}
                for k in cases:
                    dest = scratch / 'cold' / str(batch) / str(r) / tag / k
                    group[tag][k] = run_file(scratch, tag, k, b'' if tag == 'null' else ans[k], dest)
            result.append(group)
        save(out / ('heat%d.json' % (batch + 1)), dict(meta=meta(), rounds=result,
             columns=['CPU_ms', 'wall_ms', 'peak_working_set_bytes', 'available_MiB']))
        print('cold heat', batch + 1, 'complete, free MiB', gate(), flush=True)


def grade(scratch, out, cases, ans, kit, versions):
    refs = kit / 'examples/reference'
    manifest = json.loads((refs / 'manifest.json').read_bytes())
    public = [c['id'] for c in manifest['cases']]
    for k in public:
        assert cases[k] == (kit / 'examples/input' / (k + '.in')).read_bytes()
        assert ans[k] == (refs / (k + '.out')).read_bytes()
    result = []
    for i in range(2):
        group = {}
        for tag in (versions if i == 0 else versions[::-1]):
            dest = scratch / 'grade' / str(i) / tag
            runs = {}
            for k in (cases if tag in HASH else public):
                runs[k] = run_file(scratch, tag, k, ans[k], dest / k)
                if k in public:
                    (dest / 'public').mkdir(exist_ok=True)
                    shutil.copyfile(dest / k / (k + '.out'), dest / 'public' / (k + '.out'))
            scores = dest / 'scores'
            env = dict(os.environ, MAKEFUN_OUTPUT_DIR=str(dest / 'public'), MAKEFUN_REFERENCE_DIR=str(refs),
                       MAKEFUN_SCORES_DIR=str(scores))
            gate()
            sp.run(['node', str(kit / 'program/scorer/main.ts')], cwd=scratch, check=True, env=env)
            score = json.loads((scores / 'scores.json').read_bytes())
            assert score == dict(passed=1, score=100, tests_passed=3, tests_total=3)
            group[tag] = dict(runs=runs, scores=score, checks=json.loads((scores / 'checks.json').read_bytes()),
                              source=sha((scratch / tag / 'main.py').read_bytes()))
        result.append(group)
    save(out / ('grades.json' if versions == ['A', 'B'] else 'additional-grades.json'),
         dict(meta=meta(), rounds=result, scorer_node=sp.check_output(['node', '-v'], text=True).strip(),
              columns=['CPU_ms', 'wall_ms', 'peak_working_set_bytes', 'available_MiB']))
    print('two exact passes, scorer 100/100 each', versions, flush=True)


def hot(scratch, out, cases, ans):
    calls = {'null': lambda data: ''}
    for tag in 'AB':
        ns = {'__name__': 'review'}
        code = (scratch / tag / 'main.py').read_bytes()
        exec(compile(code, tag, 'exec'), ns)
        calls[tag] = ns['solve']
        for key, data in cases.items():
            assert calls[tag](data).encode() == ans[key]
    pairs = []
    reps = 16
    for r in range(12):
        files = {}
        order = ['A', 'null', 'B'] if r % 2 == 0 else ['B', 'null', 'A']
        for key, data in cases.items():
            block = {}
            for tag in order:
                gate()
                solve = calls[tag]
                before = time.process_time_ns()
                t = clock()
                results = [solve(data) for _ in range(reps)]
                wall = (clock() - t) / 1e6
                cpu = (time.process_time_ns() - before) / 1e6
                want = b'' if tag == 'null' else ans[key]
                assert all(res.encode() == want for res in results), (key, tag)
                block[tag] = [cpu, round(wall, 5)]
            files[key] = block
        pairs.append(files)
        print('hot pair', r + 1, 'complete, free MiB', gate(), flush=True)
    save(out / 'hot.json', dict(meta=meta(), reps=reps, pairs=pairs, columns=['block_CPU_ms', 'block_wall_ms']))


if __name__ == '__main__':
    mode, kit_path, work, evidence = sys.argv[1:5]
    kit = Path(kit_path).resolve()
    scratch = Path(work).resolve()
    out = Path(evidence).resolve()
    out.mkdir(parents=True, exist_ok=True)
    cases, ans = setup(scratch)
    if mode == 'grade':
        grade(scratch, out, cases, ans, kit, ['A', 'B'])
    elif mode in ('hot', 'cold'):
        (hot if mode == 'hot' else cold)(scratch, out, cases, ans)
    else:
        raise ValueError(mode)
