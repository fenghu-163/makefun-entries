"""Independent Windows review harness. Only the pinned main.py files are candidates."""
import collections
import ctypes as ct
import hashlib
import io
import itertools
import json
from pathlib import Path
import runpy
import subprocess
import sys
import time

PIN = 'a18746a01f504e06e8e97eeea91491ba2c5340b2'
SRC = Path('../iceslide-build2')
WORK = Path('local')
DATA = Path('evidence')
PUBLIC = ['ex1-worked', 'ex2-edges', 'p1-practice', 'p2-practice']
PROXY = [f'{s}-f{i:02}' for s in (6122702, 6122703) for i in range(1, 11)]
FRESH = [f'new-{i:02}' for i in range(1, 11)]
DEEP = ['long-paths']
LOW = 1 << 30


def guard(new=False):
    global LOW
    status = (ct.c_uint64 * 8)(64)
    while True:
        assert ct.windll.kernel32.GlobalMemoryStatusEx(ct.byref(status))
        free = status[2] // (1 << 20)
        LOW = min(LOW, free)
        if free >= (1536 if new else 1024):
            return free
        print(f'Paused at {free} MiB available', flush=True)
        time.sleep(12)


def prepare():
    assert sys.version_info[:2] == (3, 13) and __debug__
    mask, system = ct.c_size_t(), ct.c_size_t()
    assert ct.windll.kernel32.GetProcessAffinityMask(
        ct.c_void_p(-1), ct.byref(mask), ct.byref(system))
    assert mask.value.bit_count() == 1
    print('RAM MiB', guard(True), 'CPython', sys.version.split()[0], 'affinity', mask.value)
    DATA.mkdir(exist_ok=True)
    for name in ('A/main.py', 'B/main.py', 'oracle.py'):
        target = WORK / name
        target.parent.mkdir(parents=True, exist_ok=True)
        raw = subprocess.check_output(['git', '-C', SRC, 'show', f'{PIN}:{name}'])
        target.write_bytes(raw)
        print(name, len(raw), sha(raw))
    return [runpy.run_path(str(WORK / v / 'main.py'))['solve'] for v in 'AB']


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def paths(name):
    if name in PUBLIC:
        kit = next((SRC / 'local').glob('*-kit')) / 'examples'
        return kit / 'input' / (name + '.in'), kit / 'reference' / (name + '.out')
    root = SRC / 'local' if name in PROXY else WORK
    return root / (name + '.in'), root / (name + '.out')


def distances(grid, start):
    """Separate stopping points from every cell crossed on a slide."""
    queue = collections.deque([(start, 0)])
    stops = {start}
    passed = {start: 0}
    stride = len(grid[0])
    flat = b''.join(grid)
    while queue:
        here, n = queue.popleft()
        for step in (-stride, 1, stride, -1):
            p = here
            while flat[p + step] != 35:
                p += step
                passed.setdefault(p, n + 1)
            if p not in stops:
                stops.add(p)
                queue.append((p, n + 1))
    return passed, stops


def framed(rows):
    border = b'#' * (len(rows[0]) + 2)
    return [border, *(b'#' + row + b'#' for row in rows), border]


def check(name, raw, ref, solvers, oracle):
    assert raw.endswith(b'\n') and b'\r' not in raw
    lines = iter(raw.splitlines())
    answers = []
    groups = cells = too_far = 0
    unique = set()
    for header in lines:
        groups += 1
        if not name.startswith('ex'):
            assert 20 <= int(header) <= 200
        for _ in range(int(header)):
            h, w = map(int, next(lines).split())
            assert 12 <= h <= 25 and 12 <= w <= 25
            rows = [next(lines) for _ in range(h)]
            assert all(len(row) == w for row in rows)
            grid = framed(rows)
            flat = b''.join(grid)
            assert flat.count(b'S') == flat.count(b'G') == 1
            assert not flat.translate(None, b'SG.#')
            unique.add(flat)
            cells += h * w
            passed, _ = distances(grid, flat.index(b'S'))
            too_far += max(passed.values()) > 30
            answers.append(passed.get(flat.index(b'G'), -1))
        guard()
    expected = b''.join(b'%d\n' % x for x in answers)
    assert expected == ref, name
    assert oracle(raw, expected) == len(answers), name
    for who, solve in zip('AB', solvers):
        got = solve(io.BytesIO(raw))
        if got != answers:
            raise ValueError((name, who, len(answers), len(got),
                              next((i for i, (x, y) in enumerate(zip(got, answers)) if x != y), None)))
    return dict(file=name, groups=groups, cells=cells, boards=len(answers), unique=len(unique),
                beyond30=too_far, counts=dict(sorted(collections.Counter(answers).items())),
                input_sha256=sha(raw), output_sha256=sha(ref))


def exhaustive(solvers, oracle):
    # Every placement of S, G and ten independent walls in a 3x4 window.
    # Four widths receive 127, 128, 129 and 640 records, interleaved.
    total = 0
    signature = hashlib.sha256()
    for turn, (s, g) in enumerate(itertools.permutations(range(12), 2)):
        guard(True)
        raw, out = bytearray(), bytearray()
        for mask in range(1024):
            if mask % 128 == 0:
                raw.extend(b'128\n')
            j = mask % 8
            bucket = 2 if mask == 0 else j if j < 3 else 3
            w = 12 + (turn + bucket) % 14
            h = 12 + (turn + mask) % 14
            a = 0 if mask & 1 else h-3
            b = 0 if mask & 2 else w-4
            rows = [bytearray(b'#' * w) for _ in range(h)]
            it = iter(35 if mask >> k & 1 else 46 for k in range(10))
            for i in range(12):
                rows[a+i//4][b+i%4] = 83 if i == s else 71 if i == g else next(it)
            raw.extend(b'%d %d\n' % (h, w) + b'\n'.join(rows) + b'\n')
            grid = framed(rows)
            cells = b''.join(grid)
            out.extend(b'%d\n' % distances(grid, cells.index(b'S'))[0].get(cells.index(b'G'), -1))
        result = check('window', bytes(raw), bytes(out), solvers, oracle)
        total += result['boards']
        signature.update(raw)
        signature.update(out)
    assert total == 135168
    info = dict(boards=total, input_output_sha256=signature.hexdigest(), low_mib=LOW)
    print(info)
    (DATA / 'window.json').write_text(json.dumps(info, indent=1) + '\n')


if __name__ == '__main__':
    solvers = prepare()
    oracle = runpy.run_path(str(WORK / 'oracle.py'))['check']
    sets = {'public': PUBLIC, 'proxy': PROXY, 'fresh': FRESH, 'deep': DEEP}
    for key in sys.argv[1:] or sets:
        if key == 'window':
            exhaustive(solvers, oracle)
            continue
        results = []
        for name in sets[key]:
            ram = guard(True)
            result = check(name, *(p.read_bytes() for p in paths(name)), solvers, oracle)
            print(name, result['boards'], result['unique'], result['beyond30'], ram, LOW, flush=True)
            results.append(result)
        (DATA / f'{key}.json').write_text(json.dumps(dict(low_mib=LOW, files=results), indent=1) + '\n')
