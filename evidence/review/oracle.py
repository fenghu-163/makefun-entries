"""Independent forward coordinate BFS plus deterministic replay of the supplied checks."""
from collections import Counter, deque
from itertools import permutations, product
from pathlib import Path
from random import Random
import sys
import tarfile

sys.path.insert(0, str(Path(__file__).resolve().parent))
from measure import BLIND, HERE, setup, gate, sha, json, save, meta


def verify_kit(kit):
    manifest = json.loads((kit / 'kit.json').read_bytes())
    assert manifest['bundle_sha256'] == 'c002703955de7a163a1ee75671bd49b3063257930d28678538fcbae7bef8295d'
    assert manifest['phase'] == 'dev'
    for f in manifest['files']:
        data = (kit / f['path']).read_bytes()
        assert len(data) == f['size'] and sha(data) == f['sha256'], f['path']
    root = kit / 'harness'
    sources = {name: sig for sig, name in map(str.split, (root / 'SOURCES.sha256').read_text().splitlines())}
    heat = None
    with tarfile.open(root / 'harness-src.tar.gz', mode='r|gz') as arc:
        for member in arc:
            if member.isfile():
                data = arc.extractfile(member).read()
                assert sources.pop(member.name) == sha(data)
                if member.name == 'grader/code-heat.ts':
                    heat = data.decode()
    assert not sources and heat and 'export const AMPLIFIED_HEAT_TIMING = false' in heat
    lines = (kit / 'competition.yaml').read_text(encoding='utf-8').splitlines()
    exact = {str(n): lines[n-1] for n in (11, 15, 33, 34, 35, 36, 37, 38, 39, 45, 46, 47, 48, 54, 89, 99, 102,
                                         133, 134, 136, 137, 138, 139, 140, 141, 143, 144, 145, 250, 251, 252)}
    return dict(bundle=manifest['bundle_sha256'], files_verified=len(manifest['files']),
                sources_verified=len((root / 'SOURCES.sha256').read_text().splitlines()),
                dev_manifest=json.loads((kit / 'examples/reference/manifest.json').read_bytes()),
                kit_manifest_sha256=sha((kit / 'kit.json').read_bytes()),
                competition_yaml_sha256=sha((kit / 'competition.yaml').read_bytes()),
                verbatim_competition_yaml_lines=exact, harness=manifest['harness_version'],
                scorer=manifest['scorer_version'], amplified_heat=False)


def parse(data):
    lines = iter(data.split(b'\n'))
    count = int(next(lines))
    assert 1 <= count <= 50
    canonical = [str(count).encode()]
    boards = []
    for _ in range(count):
        h, w = map(int, next(lines).split())
        assert 3 <= h <= 100 and 3 <= w <= 100
        rows = [next(lines) for i in range(h)]
        assert all(len(row) == w and not set(row).difference(b'SG.#') for row in rows)
        assert all(b''.join(rows).count(c) == 1 for c in b'SG')
        canonical.extend([f'{h} {w}'.encode(), *rows])
        boards.append(rows)
    assert list(lines) == [b''] and b'\n'.join(canonical) + b'\n' == data
    return boards


def bfs(rows):
    # Start at S. Explicit (row,column) coordinates, no guards, packed bits or pruning.
    h, w = len(rows), len(rows[0])
    src = next((y, r.index(b'S')) for y, r in enumerate(rows) if b'S' in r)
    dst = next((y, r.index(b'G')) for y, r in enumerate(rows) if b'G' in r)
    work = deque([(*src, 0)])
    visited = [[False] * w for _ in rows]
    visited[src[0]][src[1]] = True
    while work:
        y, x, level = work.popleft()
        if (y, x) == dst:
            return level
        for dy, dx in ((2,1), (2,-1), (-2,1), (-2,-1), (1,2), (-1,2), (1,-2), (-1,-2)):
            i, j = y + dy, x + dx
            if 0 <= i < h and 0 <= j < w and not visited[i][j] and rows[i][j] != 35:
                work.append((i, j, level+1))
                visited[i][j] = True
    return -1


def replay_supplied(tag, scratch):
    # Use pinned board generators and original reverse oracle for historical test counts.
    # File fixtures are reconstructed only from blind bytes; no build log is loaded.
    import os
    root = HERE.parent / 'build'
    sys.path.insert(0, str(root))
    import verify
    work = scratch / 'replay'
    for key, data in cases.items():
        if key not in REPLAY:
            continue
        group = 'kit/examples' if key in PUBLIC else 'stress'
        for sub, suffix, value in [('input', '.in', data), ('reference', '.out', answers[key])]:
            d = work / group / sub
            d.mkdir(exist_ok=True, parents=True)
            (d / (key + suffix)).write_bytes(value)
    old = Path.cwd()
    try:
        os.chdir(work)
        gate()
        from contextlib import redirect_stdout
        from io import StringIO
        output = StringIO()
        with redirect_stdout(output):
            verify.verify(scratch / tag / 'main.py')
        assert 'Total 21580' in output.getvalue(), output.getvalue()
        gate()
        code = (scratch / tag / 'main.py').read_text()
        cross = (root / 'cross.py').read_text()
        start = cross.index('code=Path(')
        end = cross.index('count=Counter()')
        forced = code.replace('if size > 1000', 'if False')
        assert code.count('if size > 1000') == 1
        ns = {'__name__': 'review'}
        exec(forced, ns)
        cross = cross[:start] + cross[end:]
        cross = cross.replace('if ans is None:', 'if ans is not None: assert ans==oracle(rows)\n    if ans is None:')
        scope = {'ns': ns}
        with redirect_stdout(output):
            exec(compile(cross, 'replay-cross', 'exec'), scope)
        count = sum(scope['count'].values())
        assert count == 13620, count
        return dict(lines=output.getvalue().splitlines(), original_verify=21580, forced_boards=count,
                    forced_calls=5*count, verify_sha256=sha((root / 'verify.py').read_bytes()),
                    cross_sha256=sha((root / 'cross.py').read_bytes()))
    finally:
        os.chdir(old)


def check(rows, group, force=False):
    if counts[group] % 100 == 0:
        gate()
    answer = bfs(rows)
    w = len(rows[0])
    if force:
        p = (w + 2) | 1
        flat = (b'#' * (p-w)).join(rows)
        s, g = flat.index(83), flat.index(71)
    for tag, ns in solvers.items():
        got = ns['distance'](rows, w)
        assert got == answer, (tag, group, rows, got, answer)
        if force:
            for start, goal in [(s,g), (g,s)]:
                for prune in (False, True):
                    got = ns['corridor'](flat, p, start, goal, prune)
                    assert got == answer, (tag, group, start, goal, prune, rows, got, answer)
    counts[group] += 1
    forced_counts[group] += 4 * force
    return answer


PUBLIC = ('ex1-brief', 'ex2-edges', 'p1-practice')
REPLAY = PUBLIC + ('long', 'junction', 'blocked', 'open', 'unreachable', 'max', 'thin', 'sparse')
if __name__ == '__main__':
    kit, scratch, out = (Path(arg).resolve() for arg in sys.argv[1:])
    cases, answers = setup(scratch)
    save(out / 'kit.json', verify_kit(kit))
    solvers = {}
    for tag in 'AB':
        code = (BLIND / (tag + '.py')).read_bytes()
        solvers[tag] = {'__name__': 'review'}
        exec(compile(code, tag, 'exec'), solvers[tag])
    counts, forced_counts = Counter(), Counter()
    files = {}
    for k, data in cases.items():
        boards = parse(data)
        expected = [check(rows, 'corpus', True) for rows in boards]
        out_bytes = ''.join(f'{x}\n' for x in expected).encode()
        assert out_bytes == answers[k], k
        for ns in solvers.values():
            assert ns['solve'](data).encode() == out_bytes
        files[k] = dict(boards=len(boards), unreachable=expected.count(-1), max_distance=max(expected),
                        cells=sum(len(b)*len(b[0]) for b in boards), input_sha256=sha(data),
                        oracle_sha256=sha(out_bytes))
    print('verified', counts, flush=True)
    for s, g in permutations(range(9), 2):
        for other in product(b'#.', repeat=7):
            rest = iter(other)
            v = bytes(83 if j == s else 71 if j == g else next(rest) for j in range(9))
            check([v[:3], v[3:6], v[6:]], 'all3x3')
    rng = Random(202612270431)
    # Exact pitch threshold, degree/pruning cutoffs, isolated end, reversed routes and strips.
    for h, w in [(10, 97), (10, 98), (10, 99), (10, 100), (11, 89), (11, 90), (11, 91),
                 (11, 92), (12, 81), (12, 82), (12, 83), (100, 3), (3, 100), (100, 100)]:
        n = w*h
        size = (((w+2)|1) * (h-1) + w)
        for threshold in (2, 3):
            for diff in range(-2, 3):
                for i in range(5):
                    holes = set()
                    if i < 2:
                        holes.update((w+2, 2*w+1))
                    if i in (1, 2):
                        holes.update((n-w-3, n-2*w-2))
                    allowed = [j for j in range(1,n-1) if j not in holes]
                    flat = bytearray(b'#'*n)
                    for j in rng.sample(allowed, min(len(allowed), size//threshold + diff - 2)):
                        flat[j] = 46
                    flat[0], flat[-1] = 83, 71
                    rows = [bytes(flat[x:x+w]) for x in range(0, n, w)]
                    d = check(rows, 'boundary', True)
                    inv = [r[::-1].translate(bytes.maketrans(b'SG', b'GS')) for r in rows[::-1]]
                    assert check(inv, 'reversed_boundary', True) == d
    assert counts == dict(corpus=807, all3x3=9216, boundary=700, reversed_boundary=700)
    print('additional checks', counts, flush=True)
    replay = {}
    for tag in 'AB':
        replay[tag] = replay_supplied(tag, scratch)
        print(tag, replay[tag]['lines'], flush=True)
    save(out / 'oracle.json', dict(meta=meta(), files=files, direct_per_solver=counts,
         additional_forced_calls_per_solver=forced_counts, historical_replay=replay))
