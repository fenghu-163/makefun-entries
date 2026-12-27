"""Reproduce the local TSP experiment in the original Windows workspace."""
import ctypes as C
import hashlib
import json
import os
from pathlib import Path
import subprocess as sp
import sys
import time

BASE = Path(__file__).resolve().parent
ROOT = BASE.parent
LOG = BASE / 'evidence'
TMP = BASE / 'local'
ORIG = ROOT / 'kt-freeze-final/tsp'
KIT = ROOT / 'tsp-astra-20261226/kit'
PIN = '45df0aaee784ab8542f81ceca970091e01ba1212'
FILES = ['LICENSE', 'main.py', 'verify.py']
PUBLIC = ['ex1-brief', 'p1-practice']
K = C.windll.kernel32
assert __debug__ and sys.version_info[:2] == (3, 13)
assert K.SetProcessAffinityMask(C.c_void_p(-1), C.c_size_t(1 << 26))
TMP.mkdir(exist_ok=True)
LOG.mkdir(exist_ok=True)
os.environ.update(TEMP=str(TMP), TMP=str(TMP), UV_THREADPOOL_SIZE='1',
                  NODE_OPTIONS='--v8-pool-size=1', GIT_TERMINAL_PROMPT='0',
                  PATH=str(KIT.parent/'bin') + os.pathsep + os.environ['PATH'])


def memory():
    status = (C.c_uint64*8)()
    status[0] = 64
    assert K.GlobalMemoryStatusEx(status)
    return status[2] >> 20


def record(label, ram):
    with (TMP/'ram.csv').open('a') as file:
        print(time.strftime('%Y-%m-%dT%H:%M:%S'), label, ram, sep=',', file=file)


def gate(label, announce=True):
    waited = False
    while True:
        ram = memory()
        record(label, ram)
        if ram >= 1536:
            if announce or waited:
                print(label, ram, 'MiB available', flush=True)
            return ram
        if not waited:
            print(label, 'paused at', ram, 'MiB available', flush=True)
        waited = True
        time.sleep(25)


def digest(x):
    return hashlib.sha256(x).hexdigest()


def save(path, obj):
    path.write_text(json.dumps(obj, indent=2)+'\n', newline='\n')


def git(loc, *args):
    return sp.check_output(['git', '-C', loc, *args]).decode().strip()


def verify_sources():
    ref = json.loads((ROOT/'tsp-final0747/evidence/tsp.json').read_bytes())
    assert git(ORIG, 'rev-parse', 'HEAD') == ref['commit'] == PIN
    assert not git(ORIG, 'status', '--porcelain')
    assert git(ORIG, 'ls-files').splitlines() == FILES
    for name, item in ref['files'].items():
        assert digest((ORIG/name).read_bytes()) == item['sha256']
    manifest = (KIT/'kit.json').read_bytes()
    assert digest(manifest) == '8ef7a0608bdb4b652d7d1ba17d9fbdecad9d73faa63b56dab4b6f8dda1546b7e'
    items = json.loads(manifest)['files']
    assert len(items) == 15
    for item in items:
        path = KIT / item['path']
        assert path.stat().st_size == item['size']
        with path.open('rb') as f:
            assert hashlib.file_digest(f, 'sha256').hexdigest() == item['sha256']


def source(name):
    return (ORIG/'main.py' if name == 'V' else BASE/'trials'/(name+'.py')).read_bytes()


def bot(name):
    if name == 'V':
        return ORIG
    path = TMP/(name+'-'+digest(source(name))[:12])
    if not path.exists():
        path.mkdir()
        git(path, 'init', '-q', '--initial-branch=trial')
        git(path, 'config', 'core.autocrlf', 'false')
        for file in FILES:
            (path/file).write_bytes(source(name) if file=='main.py' else (ORIG/file).read_bytes())
        git(path, 'add', '--', *FILES)
        git(path, '-c', 'user.name=TSP Review', '-c', 'user.email=tsp-review@users.noreply.github.com',
            'commit', '--no-gpg-sign', '-qm', 'Evaluate '+name+' on the public kit')
    assert not git(path, 'status', '--porcelain')
    assert git(path, 'ls-files').splitlines() == FILES
    for file in FILES:
        assert (path/file).read_bytes() == (source(name) if file=='main.py' else (ORIG/file).read_bytes())
    return path


def grade(name):
    work = bot(name)
    commit = git(work, 'rev-parse', 'HEAD')
    ram = gate('grade-'+name)
    cmd = ['node', 'cli/makefun.mjs', 'grade-local', '--kit', '.', '--bot', work,
           '--commit', commit, '--driver', 'process', '--json']
    proc = sp.Popen(cmd, cwd=KIT, stdin=sp.DEVNULL, stdout=sp.PIPE, stderr=sp.PIPE)
    try:
        while True:
            try:
                out, err = proc.communicate(timeout=0.12)
                break
            except sp.TimeoutExpired:
                record('grading-'+name, memory())
    except BaseException:
        proc.wait()
        raise
    (TMP/(name+'-grade.json')).write_bytes(out)
    (TMP/(name+'-grade.err')).write_bytes(err)
    assert proc.returncode == 0, err[-500:]
    data = json.loads(out)
    assert data['valid'] and data['l1']['reproduced']
    assert data['bot']['commit'] == commit and not data['bot']['dirty']
    perf = data['result']['performance']
    assert perf['scores'] == dict(passed=1, score=100, tests_passed=2, tests_total=2)
    evidence = dict(name=name, sha256=digest(source(name)), bytes=len(source(name)), ramMiB=ram,
                    python=sys.version, bot={k:v for k,v in data['bot'].items() if k!='path'},
                    valid=data['valid'], l1=data['l1'], performance=perf, result_sha256=data['result_sha256'],
                    eligibility=data['result']['eligibility'], mismatches=data['mismatches'])
    save(LOG/(name+'-grade.json'), evidence)
    print(name, commit, perf, flush=True)


def pack(ds):
    lines = [str(len(ds))]
    for d in ds:
        lines.append(str(len(d)))
        lines.extend(' '.join(map(str, row)) for row in d)
    return ('\n'.join(lines)+'\n').encode()


def tests():
    old = ROOT/'tsp-blind-20261227/evidence/review'
    script = (old/'review.py').read_bytes()
    assert digest(script) == 'c5c35d24c32b0ebfae55c2b7c5ace86ed82bb7ca031bc0c7016d4c6a37592db8'
    import math, random
    space = dict(random=random, math=math)
    exec(script[script.index(b'def extra()'):script.index(b'def sources()')], space)
    extra = dict(space['extra']())
    log = (old/'exact.json').read_bytes()
    assert digest(log) == 'd07bf0839a721cbc7179fc4a2145816ead16d4ab1670742875e903675745b0a0'
    oracle = (ROOT/'tsp-build/evidence/build/oracle.json').read_bytes()
    assert digest(oracle) == '06e24c74c2b21781f410030504ac2adc5a09bf876ad82268bb7b853131e9cd80'
    files = json.loads(oracle)
    suite = {}
    for name, e in json.loads(log)['tests'].items():
        ds = extra[name] if name in extra else files[name][0]
        data = pack(ds)
        answer = b''.join(b'%d\n' % i for i in e['values'])
        assert digest(data) == e['input_sha256'] and digest(answer) == e['output_sha256']
        if name in PUBLIC:
            assert data == (KIT/'examples/input'/(name+'.in')).read_bytes()
            assert answer == (KIT/'examples/reference'/(name+'.out')).read_bytes()
        suite[name] = data, answer, max(map(len, ds))
    assert len(suite)==63 and sum(len(x[1].splitlines()) for x in suite.values()) == 625
    return suite


def load(code):
    ns = dict(__name__='bench')
    exec(compile(code,'main.py','exec'), ns)
    return ns


def screen(name, suite):
    ns = load(source(name))
    info = {}
    for case,(data,answer,n) in suite.items():
        gate('screen-'+name, False)
        start = time.perf_counter_ns()
        actual = ns['solve'](data)
        ms = (time.perf_counter_ns()-start)/1e6
        assert actual == answer, (name,case,actual,answer)
        info[case] = round(ms,4)
    save(LOG/(name+'-screen.json'), info)
    groups = {k:round(sum(info[k+str(i)] for i in range(10)),3) for k in 'sht'}
    print(name, len(source(name)), 'B 625/625 ms',groups,{k:info[k] for k in [
        'p1-practice','plane','cluster','random','heavy','stress14','stress15','stress16']},flush=True)


def check(name):
    ram = gate('check-'+name)
    work = bot(name)
    raw = sp.check_output([sys.executable, '-E', '-B', work/'verify.py', KIT/'examples'], cwd=work)
    report = dict(sha256=digest(source(name)), ramMiB=ram, stdout=raw.decode().splitlines())
    save(LOG/(name+'-check.json'), report)
    print(name, report['stdout'], flush=True)


if __name__ == '__main__':
    op, *names = sys.argv[1:]
    gate(op)
    verify_sources()
    if op=='screen':
        suite = tests()
    if op=='all':
        suite = tests()
    for name in names:
        if op=='all':
            grade(name)
            screen(name, suite)
            check(name)
        elif op=='screen':
            screen(name, suite)
        elif op=='grade':
            grade(name)
        elif op=='check':
            check(name)
        else:
            raise ValueError(op)
    record('end-'+op, memory())
