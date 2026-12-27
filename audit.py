"""Offline review only. Independent answers and a Windows one-core measurement."""
import csv
import ctypes as C
import gc
import itertools
import json
import os
import random
import subprocess as sp
import sys
import time
from hashlib import sha256
from heapq import heappush, heappop
from pathlib import Path

D = Path(__file__).resolve().parent
BASE = D.parent
SRC = BASE/'weightedtile-ultra1814'
REPOS = dict(B=SRC/'trial', W=SRC/'line')
PINS = dict(B='1ef7615ae10a02eae17c5dafa1261fd01428e729',
            W='0fa8518432e7df51ffef8dc6964d4abc597c832e')
BLOBS = dict(B='ca94d5e9dfb47aa0100936d4b90f12ff725023b4',
             W='c7ffbb2925707db8f6f8a041ac3989b5901a2efb')
TRANSFER = '6335dab89c47997694cd5b4bd5c5d17f74a52a0b'
OLD = BASE/'weightedtile-build2-20261227'
CASES = '885cc3005deac8377cbc0ade4d32cf097a5e1bcf'
KIT = BASE/'weightedtile-astra-20261226/kit'
OUT = D/'evidence'
WORK = D/'work'
K = C.windll.kernel32
SELF = C.c_void_p(-1)
assert __debug__ and sys.version_info[:2] == (3, 13)
assert K.SetProcessAffinityMask(SELF, 8)
low = 10**6


def memory():
    global low
    st = (C.c_uint64*8)(64)
    assert K.GlobalMemoryStatusEx(C.byref(st))
    low = min(st[2] >> 20, low)
    return st[2] >> 20


def gate(label=''):
    available = memory()
    if available < 1536:
        print('Waiting', label, available, flush=True)
        while available < 1536:
            time.sleep(5)
            available = memory()
        print('Resuming', label, available, flush=True)
    if label:
        print(label, available, 'min', low, flush=True)
    return available


def save(file, obj):
    (OUT/file).write_bytes((json.dumps(obj, indent=2)+'\n').encode())


def git(repo, *args):
    return sp.check_output(['git', '-C', repo, *args])


def verify():
    manifest = (KIT/'kit.json').read_bytes()
    assert sha256(manifest).hexdigest() == 'e86f26e8403738ca967553fefee6df1157569de8bba712c83d0082660f850566'
    for f in json.loads(manifest)['files']:
        with (KIT/f['path']).open('rb') as source:
            h = sha256()
            while block := source.read(262144):
                h.update(block)
            assert h.hexdigest() == f['sha256'] and source.tell() == f['size']
    for key, repo in REPOS.items():
        assert git(repo, 'rev-parse', 'HEAD').decode().strip() == PINS[key]
        assert not git(repo, 'status', '--porcelain', '-uall')
        assert set(git(repo, 'ls-tree', '--name-only', 'HEAD').splitlines()) == {b'LICENSE', b'main.py'}
        assert git(repo, 'rev-parse', 'HEAD:main.py').decode().strip() == BLOBS[key]
        for path in ('LICENSE','main.py'):
            assert git(repo, 'show', 'HEAD:'+path) == (repo/path).read_bytes()
        name = 'main.py' if key == 'B' else 'blind/W.py'
        assert git(repo, 'show', TRANSFER+':'+name) == (repo/'main.py').read_bytes()


def grade():
    for run, key in enumerate('BWWB'):
        gate('official '+key)
        cmd = ['node', 'cli/makefun.mjs', 'grade-local', '--kit', '.', '--bot', str(REPOS[key]),
               '--commit', PINS[key], '--driver', 'process', '--json']
        with sp.Popen(cmd, cwd=KIT, stdout=sp.PIPE, stderr=sp.PIPE) as p:
            while True:
                try:
                    raw, err = p.communicate(timeout=.1)
                    break
                except sp.TimeoutExpired:
                    memory()
            assert p.returncode == 0, (raw[-800:], err[-800:])
        (OUT/f'{key}{run//2}.json').write_bytes(raw)
        obj = json.loads(raw)
        assert obj['bot']['source'] == 'commit' and obj['bot']['commit'] == PINS[key]
        assert obj['phase'] == 'dev' and not obj['bot']['dirty']
        assert obj['valid'] and obj['status'] == 'finished' and obj['l1']['reproduced']
        scores = obj['result']['performance']['scores']
        print(key, scores, flush=True)
        assert scores == dict(passed=1, score=100, tests_passed=2, tests_total=2)
        if run >= 2:
            old = json.loads((OUT/f'{key}0.json').read_bytes())
            assert obj['result_sha256'] == old['result_sha256']
            assert obj['bot']['snapshot_sha256'] == old['bot']['snapshot_sha256']


def neighbors(k, z):
    return [j for j in range(k*k) if abs(j//k-z//k)+abs(j%k-z%k) == 1]


def moved(board, z, j):
    a = list(board)
    a[z], a[j] = a[j], a[z]
    return tuple(a)


def goal(k):
    return tuple(range(1,k*k)) + (0,)


def reachable(k, board):
    # Full permutation sign including zero, compared with the blank colour.
    b = list(board)
    odd = sum(divmod(b.index(0), k)) % 2
    for i in range(k*k-1):
        if b[i] != i+1:
            j = b.index(i+1)
            b[i], b[j] = b[j], b[i]
            odd ^= 1
    return not odd


def oracle(k, start, w, limit=None):
    if not reachable(k, start):
        return -1, 0
    target = goal(k)
    dist = [[0]+[w[t]*(abs(i//k-j//k)+abs(i%k-j%k)) for j,t in enumerate(target[:-1])]
            for i in range(k*k)]
    moves = [neighbors(k,z) for z in range(k*k)]
    q = [(0,0,start,start.index(0))]
    costs = {start:0}
    count = 0
    while q:
        _, neg, s, z = heappop(q)
        if costs[s] != -neg:
            continue
        if s == target:
            return -neg, count
        count += 1
        if limit and count > limit:
            return None, count
        if count % 8192 == 0:
            gate()
            assert count <= 300000
        for j in moves[z]:
            g = w[s[j]] - neg
            v = moved(s,z,j)
            if g < costs.get(v, g+1):
                costs[v] = g
                h = sum(row[t] for row,t in zip(dist,v))
                heappush(q,(g+h,-g,v,j))
    raise AssertionError('parity check')


def parse(raw):
    lines = iter(raw.splitlines())
    for _ in range(int(next(lines))):
        k = int(next(lines))
        assert k in (3,4)
        s = tuple(map(int,b' '.join(next(lines) for _ in range(k)).split()))
        w = [0, *map(int,next(lines).split())]
        assert sorted(s) == list(range(k*k)) and len(w) == k*k and min(w[1:]) > 0
        yield k,s,w
    assert next(lines,None) is None


def pack(rows):
    lines = [str(len(rows))]
    for k,s,w in rows:
        lines += [str(k), *(' '.join(map(str,s[i:i+k])) for i in range(0,k*k,k)),
                  ' '.join(map(str,w[1:]))]
    return ('\n'.join(lines)+'\n').encode()


def old_suite():
    index = git(OLD,'ls-tree','-r','--name-only',CASES,'blind').decode().splitlines()
    paths = [p for p in index if p.endswith('.in')]
    assert len(paths) == 29
    data = {}
    for path in paths:
        _,key,file = path.split('/')
        raw = git(OLD,'show',CASES+':'+path)
        assert key.split('_',1)[1]+'.in' == file
        if key.startswith('public_'):
            assert raw == (KIT/'examples/input'/file).read_bytes()
        data[key] = list(parse(raw))
        assert pack(data[key]) == raw
    assert sum(map(len,data.values())) == 741
    return data


def holdout():
    # Decide all file membership before loading either candidate. Random walks
    # never undo the preceding step. A plain A* work cap can favour Manhattan.
    rng = random.Random(202612272227)
    data = {}
    details = {}
    for index in range(10):
        key = f'ind_f{index+1:02d}'
        rows = []
        skipped = work = 0
        maximum = 111 if index < 3 else 45 if index < 6 else 9
        while len(rows) < maximum and (work < 18000 or len(rows) < 5):
            gate()
            i = len(rows)
            k = 3 if index < 3 or (index < 6 and i % 4 != 3) else 4
            z, prev = k*k-1, -1
            s = goal(k)
            if index < 6 and i % 21 == 0:
                steps = i % 8
            elif k == 3 and i % 2:
                s = tuple(rng.sample(s,len(s)))
                if not reachable(k,s):
                    s = moved(s,s.index(1),s.index(2))
                steps = 0
            else:
                steps = rng.randint(20,80) if k == 3 else rng.randint(32 if index < 8 else 48,70)
            for _ in range(steps):
                j = rng.choice([j for j in neighbors(k,z) if j != prev])
                s = moved(s,z,j)
                prev,z = z,j
            if i % 17 == 2 and index < 6:
                s = moved(s,s.index(1),s.index(2))
            mode = (index+i) % 5
            def weight():
                if mode < 3:
                    return rng.randint(1,(9,20,100)[mode])
                if mode == 3:
                    return round(10**rng.uniform(0,3))
                return rng.randint(50,500) if rng.randrange(5)==0 else rng.randint(1,5)
            w = [0]+[weight() for _ in range(k*k-1)]
            answer, steps = oracle(k, s, w, limit=14000)
            if answer is None:
                skipped += 1
                continue
            work += steps
            rows.append((k,s,w))
        data[key] = rows
        details[key] = dict(rows=len(rows),skipped=skipped,nodes=work)
        print(key,details[key],flush=True)
    save('draw.json',details)
    return data


def load_modules():
    modules = {}
    for key, repo in REPOS.items():
        namespace = dict(__name__='review')
        exec(compile((repo/'main.py').read_bytes(), key, 'exec'), namespace)
        modules[key] = namespace
    return modules


def checks(modules):
    # Exhaust all partial injective line assignments. Independently try
    # every subset of tiles to remove, including a shared conflict endpoint.
    patterns = twins = 0
    for k in (3,4):
        _, _, _, pieces, lines, masks = modules['W']['grids'][k]
        for w in ([0]+[1]*(k*k-1), [0]+[1000 if i%3 == 1 else i for i in range(1,k*k)]):
            cache = {0:0}
            for line,mask in zip(lines,masks):
                home = [v+1 for v in line if v < k*k-1]
                for n in range(len(home)+1):
                    for order in itertools.permutations(home,n):
                        best = sum(map(w.__getitem__,order))
                        for remove in range(1<<n):
                            left = [v for i,v in enumerate(order) if not remove>>i&1]
                            if sorted(left) == left:
                                best = min(best,sum(w[t] for t in order if t not in left))
                        for positions in itertools.combinations(line,n):
                            bits = sum(pieces[x][v] & mask for x,v in zip(positions,order))
                            assert modules['W']['cover'](bits,lines,w,cache) == best
                            patterns += 1
            # Reverse Dijkstra from the target without candidate heuristics.
            q = [(0,goal(k))]
            seen = set()
            while len(seen) < 512:
                d,s = heappop(q)
                if s in seen:
                    continue
                seen.add(s)
                z = s.index(0)
                for j in neighbors(k,z):
                    heappush(q,(d+w[s[j]],moved(s,z,j)))
                for t,v,expected in ((s,w,d),(moved(s,s.index(1),s.index(2)),w,-1),
                                     (s,[x*10**24 for x in w],d*10**24)):
                    for m in modules.values():
                        assert m['solve'](k,list(t),v) == expected
                    twins += 1
            gate()
    return dict(line_patterns=patterns,extra_per_solver=twins)


def encode(ans):
    return b''.join(b'%d\n'%v for v in ans)


def setup():
    data = old_suite() | holdout()
    record = {}
    for key,rows in data.items():
        gate(key)
        result = [oracle(*row) for row in rows]
        answers = [a for a,_ in result]
        file = key.split('_',1)[1]
        if key.startswith('public_'):
            assert encode(answers) == (KIT/'examples/reference'/(file+'.out')).read_bytes()
        record[key] = dict(answers=answers, sha256=sha256(pack(rows)).hexdigest(),
                           nodes=sum(c for _,c in result), k3=sum(k==3 for k,_,_ in rows))
    old = {}
    for p in ('expected','new'):
        old.update(json.loads(git(OLD, 'show', CASES+':blind/'+p+'.json')))
    assert len(old) == 29 and all(record[k]['answers'] == v for k,v in old.items())
    save('oracle.json',record)
    save('holdout.json',{k:rows for k,rows in data.items() if k.startswith('ind_')})
    modules = load_modules()
    for key,rows in data.items():
        gate()
        for mod in modules.values():
            assert [mod['solve'](k,list(s),w) for k,s,w in rows] == record[key]['answers']
    extra = checks(modules)
    print('checks',extra,flush=True)
    save('checks.json',extra)


def counters(handle):
    cpu = (C.c_uint64*4)()
    cycles = C.c_uint64()
    assert K.GetProcessTimes(handle, *(C.byref(cpu,i*8) for i in range(4)))
    assert K.QueryProcessCycleTime(handle,C.byref(cycles))
    return cpu[2]+cpu[3],cycles.value


def files():
    data = old_suite() | json.loads((OUT/'holdout.json').read_bytes())
    record = json.loads((OUT/'oracle.json').read_bytes())
    for key, rows in data.items():
        raw = pack(rows)
        assert sha256(raw).hexdigest() == record[key]['sha256']
        folder = WORK/key
        folder.mkdir(exist_ok=True)
        (folder/(key.split('_',1)[1]+'.in')).write_bytes(raw)
    return data,{key:v['answers'] for key,v in record.items()}


def warm():
    mods = load_modules()
    data,answers = files()
    gc.disable()
    rng = random.Random(1297)
    with (OUT/'warm.csv').open('w',newline='') as f:
        write = csv.writer(f,lineterminator='\n').writerow
        write(['round','who','file','cpu100ns','cycles','wallns'])
        for r in range(9):
            gate('warm '+str(r))
            for key in rng.sample(list(data),len(data)):
                for who in ('BW','WB')[r%2]:
                    gate()
                    solve = mods[who]['solve']
                    tests = [(k,list(s),w) for k,s,w in data[key]]
                    a,b = counters(SELF)
                    start = time.perf_counter_ns()
                    ans = [solve(*row) for row in tests]
                    end = time.perf_counter_ns()
                    c,d = counters(SELF)
                    assert ans == answers[key]
                    write([r,who,key,c-a,d-b,end-start])


def cold():
    data,answers = files()
    runs = {**REPOS,'N':WORK/'null'}
    runs['N'].mkdir(exist_ok=True)
    (runs['N']/'main.py').write_bytes(b'pass\n')
    dest = WORK/'output'
    dest.mkdir(exist_ok=True)
    rng = random.Random(19272227)
    orders = list(itertools.permutations(runs))
    with (OUT/'cold.csv').open('w',newline='',buffering=1) as f:
        write = csv.writer(f,lineterminator='\n').writerow
        write(['block','round','who','file','cpu100ns','cycles','wallns','peakbytes','available'])
        # Two qualification passes, then six independent 1+5 heats.
        # Each full run includes one fresh interpreter per file.
        for block in range(7):
            plan = [('B','W'),('W','B')] if not block else rng.sample(orders,len(orders))
            for r,order in enumerate(plan):
                gate(f'cold {block}.{r}')
                keys = rng.sample(list(data),len(data))
                for who in order:
                    repo = runs[who]
                    for key in keys:
                        before = gate()
                        file = dest/(key.split('_',1)[1]+'.out')
                        file.write_bytes(b'empty')
                        env = dict(os.environ, MAKEFUN_INPUT_DIR=str(WORK/key),
                                   MAKEFUN_OUTPUT_DIR=str(dest), MAKEFUN_BOT_DIR=str(repo))
                        start = time.perf_counter_ns()
                        with sp.Popen([sys.executable,'-P','-s',str(repo/'main.py')],cwd=WORK,
                                      stdin=sp.DEVNULL,stdout=sp.PIPE,stderr=sp.STDOUT,env=env) as p:
                            msg = p.communicate(timeout=3)[0]
                            elapsed = time.perf_counter_ns()-start
                            assert not p.returncode and not msg,(who,key,msg)
                            handle = C.c_void_p(int(p._handle))
                            cpu,cycles = counters(handle)
                            mem = (C.c_uint64*10)()
                            assert K.K32GetProcessMemoryInfo(handle,mem,C.sizeof(mem))
                        assert file.read_bytes() == (b'empty' if who=='N' else encode(answers[key]))
                        write([block,r,who,key,cpu,cycles,elapsed,mem[1],before])
                        assert elapsed < 1500000000,(key,who,elapsed)


if __name__ == '__main__':
    start = gate('start')
    OUT.mkdir(exist_ok=True)
    WORK.mkdir(exist_ok=True)
    os.environ.update(TEMP=str(WORK),TMP=str(WORK),NODE_OPTIONS='--v8-pool-size=1',
                      UV_THREADPOOL_SIZE='1',GIT_NO_REPLACE_OBJECTS='1',GIT_OPTIONAL_LOCKS='0',
                      PATH=str(KIT.parent/'bin')+os.pathsep+os.environ['PATH'])
    verify()
    for name in sys.argv[1:]:
        stage = gate(name)
        t = time.monotonic()
        try:
            {'grade':grade,'exact':setup,'warm':warm,'cold':cold}[name]()
        finally:
            end = memory()
            stats = dict(python=sys.version,exe=Path(sys.executable).name,mask=8,
                         script_start=start,stage_start=stage,minimum=low,end=end,
                         elapsed_s=round(time.monotonic()-t,3))
            print(name,stats,flush=True)
            save(name+'-ram.json',stats)
