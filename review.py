"""Independent local review. Use fresh project subdirectories, never an entry repo."""
import ctypes as ct
import hashlib
import itertools
import json
import math
import os
import random
import runpy
import subprocess as sp
import sys
import time
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
PIN = ROOT/'kenken-ultra1814/transfer'
FREEZE = ROOT/'kt-freeze-final'
KIT = ROOT/'kenkencage-build-20261227/kit'
LAB = HERE.parent/'lab'
OUT = HERE/'data'
K = ct.windll.kernel32
assert __debug__ and sys.version_info[:2] == (3, 13)
assert K.SetProcessAffinityMask(ct.c_void_p(-1), 1 << 15)
assert K.SetPriorityClass(ct.c_void_p(-1), 0x4000)
for d in [LAB, OUT, LAB/'tmp', LAB/'null', LAB/'home']:
    d.mkdir(exist_ok=True)
os.environ.update(TMP=str(LAB/'tmp'), TEMP=str(LAB/'tmp'), UV_THREADPOOL_SIZE='1',
                  NODE_OPTIONS='--v8-pool-size=1', GIT_TERMINAL_PROMPT='0')
mem = (ct.c_uint64 * 8)(64)
samples = [None, 1 << 50, None, 0]
sha = lambda b: hashlib.sha256(b).hexdigest()


def log(name, rec):
    with (OUT/(name+'.jsonl')).open('a', encoding='utf8', newline='\n') as f:
        print(json.dumps(rec, separators=(',', ':')), file=f)


def gate(phase, wait=True):
    while True:
        assert K.GlobalMemoryStatusEx(mem)
        free = mem[2] >> 20
        samples[:] = [samples[0] or free, min(samples[1], free), free, samples[3]+1]
        if not wait or free >= 1536:
            return free
        print('Holding', phase, free, flush=True)
        log('ram', [time.time(), phase, 'hold', free])
        time.sleep(5 if free >= 1024 else 20)


def git(folder, *cmd):
    return sp.check_output(['git', '-C', folder, *cmd]).strip()


def verify():
    assert git(PIN,'rev-parse','HEAD') == b'47f2321c724553ae02ea409f5e7252891d4df009'
    assert git(FREEZE,'rev-parse','HEAD') == b'687c4963244f418ee133fd211b1a93f9d654c125'
    kit = (KIT/'kit.json').read_bytes()
    assert sha(kit) == '6d276515130b0b1153f1277433ee56019e9894eea3eb8a00b7d002d1853d87d4'
    assert len(json.loads(kit)['files']) == 17
    for item in json.loads(kit)['files']:
        with (KIT/item['path']).open('rb') as f:
            assert hashlib.file_digest(f, 'sha256').hexdigest() == item['sha256']
    manifest = json.loads(git(PIN, 'show', 'HEAD:evidence/mapping.json'))
    aliases = json.loads((PIN.parent/'lab/aliases.json').read_bytes())
    for label, row in manifest.items():
        a = row['version']
        path = FREEZE/'kenkencage' if a=='base' else PIN.parent/'lab'/aliases[label]
        assert git(path,'rev-parse','HEAD').decode() == row['commit']
        assert git(path,'rev-parse','HEAD^{tree}').decode() == row['tree']
        assert not git(path,'status','--porcelain')
        assert set(git(path,'ls-files').decode().splitlines()) == set(row['files'])
        assert len(row['files']) == 5 and sum(x['bytes'] for x in row['files'].values()) == row['total'] <= 1048576
        for name, info in row['files'].items():
            data = (path/name).read_bytes()
            assert sha(data) == info['sha256'] and len(data) == info['bytes']
        assert set(os.listdir(path)) == set(row['files']) | {'.git'}
        solvers[a] = path
        log('identity',[label,a,row['commit'],row['tree'],row['total'],len((path/'main.py').read_bytes().splitlines())])
    assert len(solvers)==6
    assert git(solvers['base'],'rev-parse','HEAD') == b'5dbb7e493063e9f7e5fa08bb61a157bfbe792e64'
    meta = json.loads(git(FREEZE,'show','HEAD:evidence/cases.json'))
    for group in ('fixed','boundary','holdout'):
        for entry in meta[group]:
            name = entry['name']
            path = FREEZE/'cases'/name
            data = (path/'input'/(name+'.in')).read_bytes()
            ref = (path/'output'/(name+'.out')).read_bytes()
            assert sha(data)==entry['input'] and sha(ref)==entry['output']
            assert len(ref.splitlines()) == entry['count'] == int(data.splitlines()[0])
            if name in PUBLIC:
                assert data == (KIT/'examples/input'/(name+'.in')).read_bytes()
                assert ref == (KIT/'examples/reference'/(name+'.out')).read_bytes()
            tests[name] = data,ref
    assert len(tests)==30 and sum(len(ref.splitlines()) for _,ref in tests.values()) == 1124


def verify_tables():
    # Regenerate the relation independently including every permutation of every multiset.
    tables = {}
    for a in ('base','columns','shapes'):
        raw = (solvers[a]/'domains.txt').read_bytes()
        fields = iter(raw.split() if a=='base' else raw.split(b'\t'))
        tables[a] = dict(zip(fields,fields,strict=True))
        assert len(tables[a])==2166
    for a in ('order','eager','direct'):
        assert (solvers[a]/'domains.txt').read_bytes() == (solvers['base']/'domains.txt').read_bytes()
    total = 0
    for n,m in itertools.product(range(3,9), range(2,6)):
        gate('table')
        expected = {}
        for tup in itertools.combinations_with_replacement(range(1,n+1), m):
            ops = [('+',sum(tup)),('*',math.prod(tup))]
            if m==2:
                if tup[1]>tup[0]:
                    ops.append(('-',tup[1]-tup[0]))
                q,r = divmod(tup[1],tup[0])
                if not r:
                    ops.append(('/',q))
            values = set(itertools.permutations(bytes(48+d for d in tup)))
            for op in ops:
                expected.setdefault(op,set()).update(values)
        for (op,t),values in expected.items():
            raw = tables['base'].pop(f'{n}{m}{op}{t}'.encode())
            ordered = sorted(map(bytes,values))
            assert raw == b''.join(ordered)
            total += len(ordered)
            key = f'{n}{op} {t} {m}'.encode()
            cols = list(map(bytes,zip(*ordered)))
            assert tables['columns'].pop(key) == b' '.join(cols)+b'\n'
            if m>=4 and len(values)>=64:
                for pairs in [[(0,1),(0,2),(0,3),(1,2),(1,3),(2,3)],[(0,4),(1,4),(2,4),(3,4)]][:m-3]:
                    cols.append(bytes(48+sum((x[i]==x[j])<<p for p,(i,j) in enumerate(pairs)) for x in ordered))
            assert tables['shapes'].pop(key) == b' '.join(cols)+b'\n'
    assert not any(tables.values())
    log('checks',['tables',2166,total])


def puzzles(data):
    buf = iter(data.splitlines())
    for _ in range(int(next(buf))):
        n,k = map(int,next(buf).split())
        cages = []
        for _ in range(k):
            op,t,m,*flat = next(buf).decode('ascii').split()
            coords = iter(map(int,flat))
            cells = list(zip(coords,coords,strict=True))
            assert len(cells)==int(m)
            cages.append((op,int(t),cells))
        yield n,cages
    assert next(buf,None) is None


def reference_check():
    seen = set()
    for name,(data,ref) in tests.items():
        hist = Counter()
        for (n,cages),digits in zip(puzzles(data),ref.splitlines(),strict=True):
            grid = list(map(int, digits.decode()))
            assert 3<=n<=8 and len(grid)==n*n
            for i in range(n):
                assert set(grid[i*n:(i+1)*n]) == set(grid[i::n]) == set(range(1,n+1))
            assert sorted(p for _,_,cells in cages for p in cells)==list(itertools.product(range(n),repeat=2))
            seen.add((n,tuple(sorted((op,t,tuple(sorted(cells))) for op,t,cells in cages))))
            hist['n'+str(n)] += 1
            hist['no_eq'] += int(all(op!='=' for op,_,_ in cages))
            for op,t,cells in cages:
                v = [grid[r*n+c] for r,c in cells]
                assert t>0 and len(v) in ({'=':[1],'-':[2],'/':[2]}.get(op,range(2,6)))
                if op=='/':
                    assert max(v)==min(v)*t
                else:
                    assert {'=':v[0],'+':sum(v),'*':math.prod(v),'-':max(v)-min(v)}[op]==t
                hist[op]+=1
                hist['size'+str(len(v))]+=1
                hist['repeated'] += int(op in '+*' and len(set(v))<len(v))
                if len(cells)==2:
                    hist['nonadj'] += int(sum(abs(x-y) for x,y in zip(*cells))>1)
        log('mix',[name,hist,len(seen)])


def transform():
    funcs = {a:runpy.run_path(str(p/'main.py'))['solve'] for a,p in solvers.items()}
    rng = random.Random(20261227)
    # Replay the exact public permutation inputs, then change the row and column labels too.
    published = iter(json.loads(line) for line in git(PIN,'show','HEAD:evidence/permuted.jsonl').splitlines())
    for mode in ('permute','new'):
        counts = 0
        for name in (PUBLIC if mode=='permute' else tests):
            data,ref = tests[name]
            for run in range(12 if mode=='permute' else 1):
                lines = [data.splitlines()[0]]
                answers = []
                for (n,cages),digits in zip(puzzles(data),ref.splitlines(),strict=True):
                    rows,cols = list(range(n)),list(range(n))
                    if mode=='new':
                        rng.shuffle(rows)
                        rng.shuffle(cols)
                    def move(r,c):
                        return (cols[c],rows[r]) if mode=='new' else (r,c)
                    grid = bytearray(n*n)
                    for i,d in enumerate(digits):
                        r,c = move(*divmod(i,n))
                        grid[n*r+c]=d
                    answers.append(bytes(grid))
                    block = []
                    for op,t,cells in cages:
                        rng.shuffle(cells)
                        flat = itertools.chain.from_iterable(move(*p) for p in cells)
                        block.append(' '.join(map(str,[op,t,len(cells),*flat])).encode())
                    rng.shuffle(block)
                    lines.append(f'{n} {len(block)}'.encode())
                    lines.extend(block)
                batch = b'\n'.join(lines)+b'\n'
                answer = b'\n'.join(answers)+b'\n'
                info = [name,run,len(answers),sha(batch),sha(answer)]
                if mode=='permute':
                    assert info == next(published)[:5]
                for a,fn in funcs.items():
                    gate(mode)
                    assert fn(batch)==answer,(mode,name,run,a)
                log(mode,info)
                counts+=len(answers)
        assert counts == (708 if mode=='permute' else 1124)
    assert next(published,None) is None


def public():
    home = LAB/'home'
    env = dict(os.environ, HOME=str(home),USERPROFILE=str(home),APPDATA=str(home/'app'),
               LOCALAPPDATA=str(home/'local'),CODEX_HOME=str(home/'codex'),
               PATH=str(ROOT/'kenkencage-astra-20261226/bin')+os.pathsep+os.environ['PATH'])
    for a,p in solvers.items():
        rev = git(p,'rev-parse','HEAD').decode()
        start = gate('grade')
        proc = sp.run(['node','cli/makefun.mjs','grade-local','--kit','.','--bot',p,
                       '--commit',rev,'--driver','process','--json'],cwd=KIT,env=env,
                      stdin=sp.DEVNULL,capture_output=True)
        gate('grade-out',False)
        (LAB/(a+'.json')).write_bytes(proc.stdout)
        (LAB/(a+'.err')).write_bytes(proc.stderr)
        assert proc.returncode==0,(a,proc.stderr[-300:])
        record = json.loads(proc.stdout)
        assert record['valid'] and record['l1']['reproduced'] and not record['bot']['dirty']
        assert record['bot']['commit']==rev and record['driver']=='process'
        scores = record['result']['performance']['scores']
        assert scores==dict(score=100,passed=1,tests_passed=3,tests_total=3)
        assert [part['earned'] for part in record['breakdown']['parts']]==[34,33,33]
        log('public',dict(arm=a,commit=rev,raw_sha256=sha(proc.stdout),scores=scores,ram=start,
                          valid=record['valid'],dirty=record['bot']['dirty'],reproduced=record['l1']['reproduced'],
                          eligibility=record['result']['eligibility'],examples=record['examples'],
                          result_sha256=record['result_sha256'],mismatches=record['mismatches']))
        print('grade',a,scores,flush=True)


def cold_one(a,name,series):
    data,ref = tests[name]
    path = solvers.get(a,LAB/'null')
    directory = LAB/series/name
    inp, out = directory/'in', directory/a
    out.mkdir(parents=True)
    inp.mkdir(exist_ok=True)
    stem = 'q-17' if series=='exact2' else name
    filename = inp/(stem+'.in')
    if not filename.exists():
        filename.write_bytes(data)
    assert filename.read_bytes()==data
    env = dict(os.environ, MAKEFUN_INPUT_DIR=str(inp), MAKEFUN_OUTPUT_DIR=str(out), MAKEFUN_BOT_DIR=str(path))
    cmd = [sys.executable,'-P','-s',str(path/'main.py')]
    ram = gate(series)
    before = time.perf_counter_ns()
    with sp.Popen(cmd,env=env,cwd=directory if series=='exact2' else LAB,
                  stdin=sp.DEVNULL,stdout=sp.PIPE,stderr=sp.PIPE) as proc:
        stdout,stderr = proc.communicate(timeout=5)
        wall_ns = time.perf_counter_ns()-before
        assert proc.returncode==0 and not stdout and not stderr,(series,name,a,stderr)
        handle = ct.c_void_p(int(proc._handle))
        times = [ct.c_uint64() for _ in range(4)]
        assert K.GetProcessTimes(handle,*map(ct.byref,times))
        cpu_us = round((times[2].value+times[3].value)/10)
        cycles = ct.c_uint64()
        assert K.QueryProcessCycleTime(handle,ct.byref(cycles))
        info = (ct.c_uint64*10)()
        info[0] = ct.sizeof(info)
        assert ct.windll.psapi.GetProcessMemoryInfo(handle,info,ct.sizeof(info))
    gate('after',False)
    assert wall_ns<1_300_000_000,(series,name,a,wall_ns)
    if a!='null':
        result = out/(stem+'.out')
        assert list(out.iterdir())==[result] and result.read_bytes()==ref,(series,name,a)
    return [cpu_us,wall_ns,cycles.value,info[1],ram]


def exact():
    for i in (1,2):
        for j,name in enumerate(tests):
            order = sorted(solvers,reverse=(i==2))
            k = j%len(order)
            rec = {a:cold_one(a,name,'exact'+str(i)) for a in order[k:]+order[:k]}
            log('exact',[i,name,len(tests[name][1].splitlines()),rec])
        print('exact',i,'all 30 files',flush=True)


def heats():
    (LAB/'null/main.py').write_bytes(b'pass\n')
    names = [f'synthetic{i:02d}' for i in range(1,11)]
    rng = random.Random(873121)
    # Every arm (including null) appears once per order position in each round over seven heats.
    orders = [rng.sample([*solvers,'null'],7) for _ in range(7)]
    for b in range(7):
        for r,order in enumerate(orders):
            row = {a:[cold_one(a,name,f'h{b}r{r}') for name in names] for a in order[b:]+order[:b]}
            log('heat',[b,r,row])
        print('heat',b,'finished',samples,flush=True)


if __name__=='__main__':
    solvers,tests = {},{}
    PUBLIC = ['ex1-brief','ex2-edges','p1-practice']
    assert not list(OUT.iterdir()),'Use a fresh review directory for a new run'
    try:
        for step in (verify,verify_tables,reference_check,public,exact,transform,heats):
            print(step.__name__,gate(step.__name__),flush=True)
            log('ram',[time.time(),step.__name__,'start',samples])
            step()
    finally:
        gate('end',False)
        log('ram',[time.time(),'end',sys.version,samples])
        print(samples,flush=True)
