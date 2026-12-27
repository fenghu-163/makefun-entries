"""Local Windows review. Use Python 3.13 -B -P -s from the repository root."""
import csv
import ctypes as ct
import datetime
import json
import os
from pathlib import Path
import random
import subprocess as sp
import sys
import time

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import check as c
from check import W, SRC, digest, load

OUT = HERE / 'results'
KIT = (HERE.parents[1] / 'gameoflife-astra-20261226/kit').resolve()
EXPECTED = json.loads((c.EV / 'checks.json').read_bytes())
CASES = EXPECTED['cases']
OUT.mkdir(exist_ok=True)
W.mkdir(exist_ok=True)
RAM = OUT / 'ram.csv'


def sample():
    mem = (ct.c_uint64 * 8)(64)
    if not c.K32.GlobalMemoryStatusEx(ct.byref(mem)):
        raise ct.WinError(ct.get_last_error())
    return mem[2] >> 20


def gate(label='', minimum=1536):
    while True:
        free = sample()
        if label or free < minimum:
            stamp = datetime.datetime.now().astimezone().isoformat(timespec='seconds')
            print(stamp, label, free, 'MiB', 'wait' if free < minimum else 'ready', flush=True)
            with RAM.open('a', encoding='utf8', newline='') as f:
                csv.writer(f, lineterminator='\n').writerow([stamp,label,free])
        if free >= minimum:
            return free
        time.sleep(60)


def stage():
    # Use the two verbatim handwritten function definitions in isolation
    # and together. No code generation, candidate selection or dispatch at run time.
    for name, sha in EXPECTED['hashes'].items():
        assert digest((SRC / name).read_bytes()) == sha
    base = (SRC / 'B.py').read_bytes()
    i, j, k = (base.index(b'def ' + key) for key in (b'evolve(', b'band(', b'moments('))
    packed = (HERE / 'packed.py').read_bytes().rstrip() + b'\n\n\n'
    cached = (HERE / 'cached.py').read_bytes().rstrip() + b'\n\n\n'
    data = {'B':base, 'P':base[:i]+packed+base[j:], 'M':base[:j]+cached+base[k:],
            'R':base[:i]+packed+cached+base[k:], 'N':b''}
    hashes = {}
    for tag, source in data.items():
        root = W / tag
        root.mkdir(exist_ok=True)
        path = root / 'main.py'
        path.write_bytes(source)
        assert list(root.iterdir()) == [path]
        hashes[tag] = dict(sha256=digest(source), bytes=len(source), lines=len(source.splitlines()))
    return hashes


def modules():
    import runpy
    from types import SimpleNamespace
    return {t: SimpleNamespace(**runpy.run_path(str(W / t / 'main.py'), run_name=t))
            for t in 'BPMR'}


def public():
    hashes = stage()
    outputs = {}
    for tag, mod in modules().items():
        outputs[tag] = {}
        for p in sorted((KIT / 'examples/input').glob('*.in')):
            ref = (KIT / 'examples/reference' / (p.stem + '.out')).read_bytes()
            assert mod.solve(p.read_bytes()) == ref == EXPECTED['public'][p.name].encode()
            outputs[tag][p.name] = ref.decode()
    return dict(programs=hashes, public=outputs, version=sys.version, cpu=c.CPU)


def grade():
    result = public()
    gate('kit integrity')
    manifest = json.loads((KIT / 'kit.json').read_bytes())
    pinned = json.loads((c.EV / 'kit.json').read_bytes())
    assert digest((KIT / 'kit.json').read_bytes()) == pinned['kit.json']
    for item in manifest['files']:
        f = KIT / item['path']
        assert f.stat().st_size == item['size']
        with f.open('rb') as stream:
            import hashlib
            assert hashlib.file_digest(stream, 'sha256').hexdigest() == item['sha256'] == pinned[item['path']]
    result['kit_files'] = len(pinned)-1
    env = c.botenv()
    env['PATH'] = str(Path(sys.executable).parent) + os.pathsep + env['PATH']
    env['UV_THREADPOOL_SIZE'] = '1'
    for tag in 'BPMR':
        gate('official grade ' + tag)
        proc = sp.run(['node', 'cli/makefun.mjs', 'grade-local', '--driver', 'process',
                       '--kit', '.', '--bot', str(W / tag)],
                      env=env, cwd=KIT, stdout=sp.PIPE, stderr=sp.PIPE)
        (OUT / ('grade-' + tag + '.txt')).write_bytes(proc.stdout)
        if proc.stderr:
            (W / ('grade-' + tag + '.err')).write_bytes(proc.stderr)
            print(proc.stderr[-500:])
        proc.check_returncode()
        assert b'"passed":1,"score":100,"tests_passed":2,"tests_total":2' in proc.stdout
        assert b'reproduced byte for byte' in proc.stdout
        gate('grade passed ' + tag)
    save('public',result)


def save(name, result):
    (OUT / (name + '.json')).write_text(json.dumps(result, indent=2) + '\n', encoding='utf8', newline='\n')


def exact():
    import extra
    extra.algebra()
    mods = modules()
    extra.mods = list(mods.values())
    extra.room = gate
    v = load('verify')
    for tag, m in mods.items():
        gate('small and boundary ' + tag)
        v.small(m.solve)
        gate()
        v.boundaries(m.solve)
    gate('3x4 exhaustive')
    for t in range(2):
        for i in range(4096):
            if i % 128 == 0:
                gate()
            extra.state({divmod(j,4) for j in range(12) if i>>j & 1},3,4,t,[0,1,2,5])
    for h,w in [(3,5),(3,17),(5,3),(7,11)]:
        for t in range(2):
            gate()
            live = {divmod(i,w) for i in range(h*w) if extra.rng.random() < 0.38}
            extra.state(live,h,w,t,[31,32,33,1500,1501,1601])
    gate('routing')
    transitions = extra.transitions()
    # All arrangements of column heights on rings up to width 7.
    # The per-column bit patterns vary independently of the heights.
    import itertools
    count = 0
    for w in range(3, 8):
        gate('guard width ' + str(w))
        for heights in itertools.product(range(4), repeat=w):
            if count % 256 == 0:
                gate()
            cols = [extra.rng.choice(((0,), (1,2,4), (3,5,6), (7,))[n]) for n in heights]
            live = {(r,j) for j,x in enumerate(cols) for r in range(3) if x>>r & 1}
            x = extra.bits(live,w)
            # No partial-column shortcut in the independent bit-plane reference.
            ref = mods['B'].evolve(x,3,w,16,True)
            assert mods['M'].band(x,w,16) == ref, (w, cols)
            count += 1
    rows = {}
    for group, generator in [('orig', v.pack()), ('held', c.held(v))]:
        manifest = json.loads((SRC / (group + '.json')).read_bytes())
        for name, data in generator:
            gate('oracle ' + name)
            sha = digest(data)
            assert sha == CASES[name]['sha'] == manifest[name][1]
            ans = v.checked_reference(data)
            assert ans.decode() == CASES[name]['expected'] == manifest[name][0]
            for mod in mods.values():
                gate()
                assert mod.solve(data) == ans, (mod.__name__, name)
            root = W / 'input' / name
            root.mkdir(parents=True, exist_ok=True)
            (root / (name + '.in')).write_bytes(data)
            rows[name] = sha
    assert list(rows) == list(CASES) and len(rows)==43 and len(set(rows.values()))==37
    save('exact',dict(programs=stage(),small=2548,boundary=78,exhaustive=32768,cycle=48,truth_rows=16,
                      transitions=transitions,guard_height_vectors=count,slots=rows))
    gate('exact passed')


if __name__ == '__main__':
    gate('start', 1024)
    stage()
    for action in sys.argv[1:]:
        if action == 'public':
            print(public())
        else:
            gate('before ' + action)
            {'grade':grade,'exact':exact}[action]()
    gate('end', 1024)
