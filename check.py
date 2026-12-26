"""Windows review only. Nothing here belongs in a contest entry."""
import ctypes as ct
import hashlib
import importlib.util
import inspect
import json
import os
from pathlib import Path
import random
import subprocess as sp
import sys
import time

ROOT = Path(__file__).resolve().parent
SRC = ROOT / 'blind'
EV = ROOT / 'evidence'
W = ROOT / 'work'
K32 = ct.WinDLL('kernel32', use_last_error=True)
CPU = int(os.environ.get('REVIEW_CPU', 20))
if not K32.SetProcessAffinityMask(ct.c_void_p(-1), ct.c_size_t(1 << CPU)):
    raise ct.WinError(ct.get_last_error())
assert sys.flags.safe_path and sys.flags.no_user_site and __debug__
assert sys.version_info[:2] == (3, 13)
sys.dont_write_bytecode = True


def room():
    # MEMORYSTATUSEX starts with two DWORDs, followed by seven 64-bit counters.
    mem = (ct.c_uint64 * 8)(64)
    while True:
        if not K32.GlobalMemoryStatusEx(ct.byref(mem)):
            raise ct.WinError(ct.get_last_error())
        free = mem[2] >> 20
        if free >= 1536:
            return free
        print('Waiting for available RAM, MiB', free, flush=True)
        time.sleep(10)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def save(name, value):
    (EV / name).write_text(json.dumps(value, indent=2) + '\n', encoding='utf8', newline='\n')


def load(name):
    spec = importlib.util.spec_from_file_location(name, SRC / (name + '.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def botenv():
    return {k: v for k, v in os.environ.items() if k.upper() in
            ('SYSTEMROOT', 'WINDIR', 'COMSPEC', 'PATHEXT', 'PATH',
             'USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'PROCESSOR_ARCHITECTURE')
            } | {'TEMP': str(W), 'TMP': str(W), 'TMPDIR': str(W)}


def stage():
    room()
    EV.mkdir(exist_ok=True)
    W.mkdir(exist_ok=True)
    for tag in 'ABN':
        directory = W / tag
        directory.mkdir(exist_ok=True)
        data = (SRC / (tag + '.py')).read_bytes() if tag != 'N' else b''
        (directory / 'main.py').write_bytes(data)
    return {p.name: digest(p.read_bytes()) for p in sorted(SRC.glob('*')) if p.is_file()}


def checkkit(kit):
    manifest = json.loads((kit / 'kit.json').read_bytes())
    assert manifest['competition'] == 'u-zbgdsb-game-of-life-sprint-fastest-sparse-and-dense-0965d356'
    hashes = {'kit.json': digest((kit / 'kit.json').read_bytes())}
    for f in manifest['files']:
        data = (kit / f['path']).read_bytes()
        hashes[f['path']] = digest(data)
        assert hashes[f['path']] == f['sha256'] and len(data) == f['size']
    assert hashes['RULES.txt'] == '9fd147134e26cb0758f1f40aa620c97885ffe502de2be35b219ddf11bf8ea638'
    assert hashes['competition.yaml'] == '475a454ccf17a34ab302596d04214d0d9b11d82b34529d1bcc35ce887f1fea9c'
    rules = (kit / 'RULES.txt').read_bytes().splitlines(keepends=True)
    # Copy verbatim clauses with the task, checks, test descriptions, timing and stage.
    (EV / 'rules-extract.txt').write_bytes(b''.join(rules[:63] + rules[88:107] + rules[113:115]))
    spec = (kit / 'competition.yaml').read_bytes().splitlines(keepends=True)
    clauses = spec[80:81] + spec[90:91] + spec[106:138] + spec[202:211] + spec[232:236]
    (EV / 'competition-extract.txt').write_bytes(b''.join(clauses))
    save('kit.json', hashes)
    print(len(hashes)-1, 'manifest files checked', flush=True)
    return manifest


def grade(kit):
    stage()
    checkkit(kit)
    env = botenv()
    env['PATH'] = str(Path(sys.executable).parent) + os.pathsep + env['PATH']
    for tag in 'AB':
        room()
        proc = sp.run(['node', 'cli/makefun.mjs', 'grade-local', '--driver', 'process',
                       '--kit', '.', '--bot', str(W / tag)],
                      env=env, cwd=kit, stdout=sp.PIPE, stderr=sp.PIPE)
        (EV / ('grade-' + tag + '.txt')).write_bytes(proc.stdout)
        if proc.stderr:
            (W / ('grade-' + tag + '.err')).write_bytes(proc.stderr)
            print(proc.stderr[-900:])
        print(tag, proc.returncode, proc.stdout[:800], flush=True)
        proc.check_returncode()
        assert b'"passed":1,"score":100,"tests_passed":2,"tests_total":2' in proc.stdout
        assert b'reproduced byte for byte' in proc.stdout


def held(v):
    # Only the input recipe in f8791861:evidence/build/hold.py. Verify each digest.
    for seed in (72168, 72169):
        namespace = vars(v).copy()
        exec(inspect.getsource(v.pack).replace('72164', str(seed)), namespace)
        for name, data in namespace['pack']():
            yield str(seed) + name, data
            if seed == 72168 and name in ('ships', 'gun', 'acorn'):
                header, raw = data.split(b'\n', 1)
                h, w, g, t = map(int, header.split())
                cells = (divmod(i, w + 1) for i, b in enumerate(raw) if b == 35)
                yield 'turn' + name, v.render(w, h, g, t, ((x+7, h+10-y) for y, x in cells))
        rng = random.Random(seed)
        for h,w,g,t,f in [(380,510,1010,0,.3), (300,360,1347,1,.45),
                          (50,65,18000,1,.38), (170,210,4000,0,.31), (3,4901,6400,1,.37)]:
            cells = (divmod(i, w) for i in range(h*w) if rng.random() < f)
            yield str(seed) + 'near' + str(h), v.render(h,w,g,t,cells)


def check(kit):
    hashes = stage()
    checkkit(kit)
    v = load('verify')
    solvers = [load(tag).solve for tag in 'AB']
    rows = {}
    seen = {}
    for pack, generator in [('orig', v.pack()), ('held', held(v))]:
        expected = json.loads((SRC / (pack + '.json')).read_bytes())
        ids = []
        for name, data in generator:
            room()
            sha = digest(data)
            ids.append(name)
            answer = v.checked_reference(data)
            assert [answer.decode(), sha] == expected[name], name
            for solve in solvers:
                assert solve(data) == answer, (solve.__module__, name)
            inp = W / 'input' / name
            inp.mkdir(parents=True, exist_ok=True)
            (inp / (name + '.in')).write_bytes(data)
            rows[name] = dict(group=pack, sha=sha, header=data.split(b'\n',1)[0].decode(),
                              expected=answer.decode(), first=seen.setdefault(sha, name),
                              bytes=len(data), live=data.count(b'#'))
            print(name, rows[name]['header'], 'ok', flush=True)
        assert list(expected) == ids
    public = {}
    for p in sorted((kit / 'examples/input').glob('*.in')):
        data = p.read_bytes()
        ref = (kit / 'examples/reference' / (p.stem + '.out')).read_bytes()
        assert all(solve(data) == ref for solve in solvers)
        public[p.name] = ref.decode()
    assert len(rows) == 43
    save('checks.json', dict(hashes=hashes, version=sys.version, public=public,
                             cases=rows, unique=len(seen)))
    print('slots',len(rows),'distinct',len(seen),'public',public,flush=True)


if __name__ == '__main__':
    action, target = sys.argv[1:]
    {'check': check, 'grade': grade}[action](Path(target).resolve())
