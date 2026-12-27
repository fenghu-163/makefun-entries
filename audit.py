"""Local audit only. Run from the WeightedTile project in 64-bit Windows Python 3.13."""
import ctypes as ct
from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess
import sys
import time


HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
KIT = ROOT / 'weightedtile-astra-20261226/kit'
PRIOR = ROOT / 'weightedtile-build2-20261227/blind'
WORK = HERE.parent / 'work'
OUT = HERE / 'evidence'
PINS = {
    'trial': '1ef7615ae10a02eae17c5dafa1261fd01428e729',
    'line': '0fa8518432e7df51ffef8dc6964d4abc597c832e',
    'queue': '7ae80840a1aebe892df85f3b23fd8cd8eb9a591e',
}
K = ct.windll.kernel32
SELF = ct.c_void_p(-1)
assert __debug__ and sys.version_info[:2] == (3, 13)
assert K.SetProcessAffinityMask(SELF, 8)
WORK.mkdir(exist_ok=True)
OUT.mkdir(exist_ok=True)
os.environ.update(TEMP=str(WORK), TMP=str(WORK), NODE_OPTIONS='--v8-pool-size=1',
                  UV_THREADPOOL_SIZE='1', GIT_NO_REPLACE_OBJECTS='1', GIT_OPTIONAL_LOCKS='0',
                  PATH=str(KIT.parent / 'bin') + os.pathsep + os.environ['PATH'])
low = 10**9


def ram():
    global low
    status = (ct.c_uint64 * 8)(64)
    assert K.GlobalMemoryStatusEx(ct.byref(status))
    mib = status[2] >> 20
    low = min(low, mib)
    return mib


def gate(label=''):
    paused = False
    while (mib := ram()) < 1536:
        if not paused:
            print('PAUSE', label, 'available MiB', mib, flush=True)
        paused = True
        time.sleep(5)
    if label or paused:
        print(label, 'available MiB', mib, 'min', low, flush=True)
    return mib


def save(path, obj):
    path.write_bytes((json.dumps(obj, indent=2) + '\n').encode())


def git(path, *args):
    return subprocess.check_output(['git', '-C', path, *args]).decode().strip()


def check(name):
    repo = HERE.parent / name
    pin = git(repo, 'rev-parse', 'HEAD')
    assert pin == PINS[name] and not git(repo, 'status', '--porcelain', '-uall')
    assert set(p.name for p in repo.iterdir()) == {'.git', 'main.py', 'LICENSE'}
    for file in ('main.py', 'LICENSE'):
        assert git(repo, 'rev-parse', pin+':'+file) == git(repo, 'hash-object', '--no-filters', file)
    assert git(repo, 'rev-parse', 'HEAD:LICENSE') == 'e80f5593912959b7b8c28a42f2fab0cc0227b3e0'
    if name == 'trial':
        assert git(repo, 'rev-parse', 'HEAD:main.py') == 'ca94d5e9dfb47aa0100936d4b90f12ff725023b4'
    else:
        assert git(repo, 'rev-parse', 'HEAD^') == PINS['trial']
    return repo


def verify_kit():
    raw = (KIT / 'kit.json').read_bytes()
    assert sha256(raw).hexdigest() == 'e86f26e8403738ca967553fefee6df1157569de8bba712c83d0082660f850566'
    manifest = json.loads(raw)
    assert len(manifest['files']) == 15 and manifest['phase'] == 'dev'
    for item in manifest['files']:
        data = (KIT / item['path']).read_bytes()
        assert len(data) == item['size'] and sha256(data).hexdigest() == item['sha256']
    return manifest


def grade():
    first = gate('verify kit')
    manifest = verify_kit()
    results = []
    for name in [*PINS, *reversed(PINS)]:
        repo = check(name)
        pin = PINS[name]
        cmd = ['node', 'cli/makefun.mjs', 'grade-local', '--kit', '.', '--bot', str(repo),
               '--commit', pin, '--driver', 'process', '--json']
        before = gate('grade ' + name)
        with subprocess.Popen(cmd, cwd=KIT, stdout=subprocess.PIPE, stderr=subprocess.PIPE) as p:
            while True:
                try:
                    raw, err = p.communicate(timeout=0.1)
                    break
                except subprocess.TimeoutExpired:
                    ram()
        after = ram()
        file = OUT / f'{name}-{len(results)//3}.json'
        file.write_bytes(raw)
        assert p.returncode == 0 and not err, err
        run = json.loads(raw)
        assert run['competition'] == manifest['competition'] and run['phase'] == 'dev'
        assert run['bot']['commit'] == pin and run['bot']['source'] == 'commit' and not run['bot']['dirty']
        assert run['valid'] and run['status'] == 'finished' and run['l1']['reproduced']
        scores = run['result']['performance']['scores']
        assert scores == dict(passed=1, score=100, tests_passed=2, tests_total=2)
        freeze = ROOT / 'weightedtile-freeze3-20261227/evidence/1ef7615a.json'
        old = json.loads(freeze.read_bytes())
        assert run['examples'] == old['examples']
        if name == 'trial':
            assert run['bot']['snapshot_sha256'] == old['bot']['snapshot_sha256']
            assert run['result_sha256'] == old['result_sha256']
        if len(results) >= 3:
            previous = json.loads((OUT / (name+'-0.json')).read_bytes())
            for key in ('result_sha256', 'action_log_sha256', 'bot'):
                assert run[key] == previous[key]
        check(name)
        results.append(dict(file=file.name, before=before, after=after, minimum=low,
                            exit=p.returncode, sha256=sha256(raw).hexdigest(), scores=scores))
        print(file.name, scores, 'available MiB', after, 'min', low, flush=True)
        save(OUT / 'grade.json', dict(start=first, bundle=manifest['bundle_sha256'],
                                     files=len(manifest['files']), python=sys.version, runs=results))


if __name__ == '__main__':
    grade()
