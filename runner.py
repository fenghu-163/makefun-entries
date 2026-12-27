"""Single-core Windows test harness. Keep this outside the solver repositories."""
import ctypes as c
import hashlib
import itertools
import json
import os
from pathlib import Path
import random
import runpy
import subprocess as sp
import sys
import time

HERE = Path(__file__).resolve().parent
LAB = HERE.parent/'lab'
ROOT = HERE.parent.parent
FREEZE = ROOT/'kt-freeze-final'
BUILD = ROOT/'kenkencage-build-20261227'
KIT = BUILD/'kit'
BASE = FREEZE/'kenkencage'
RESULTS = HERE/'evidence'
MASK = 1 << 15
NULL = 'null'
K = c.windll.kernel32
assert sys.version_info[:2] == (3, 13) and __debug__
assert K.SetProcessAffinityMask(c.c_void_p(-1), c.c_uint64(MASK))
assert K.SetPriorityClass(c.c_void_p(-1), 0x4000)
for d in [LAB, RESULTS, LAB/'temp', LAB/'scratch', LAB/'run', LAB/'null']:
    d.mkdir(parents=True, exist_ok=True)
os.environ.update(TEMP=str(LAB/'temp'), TMP=str(LAB/'temp'), GIT_TERMINAL_PROMPT='0')
clock = time.perf_counter_ns
sha = lambda b: hashlib.sha256(b).hexdigest()
mem = (c.c_uint64 * 8)()
mem[0] = 64
state = {'min':2**60, 'last':0, 'start':0}


def ram():
    assert K.GlobalMemoryStatusEx(mem)
    now = mem[2] // 1024
    if not state['start']:
        state['start'] = now
    state['min'] = min(state['min'], now)
    state['last'] = now
    return now


def log(name, data):
    with (RESULTS/(name+'.jsonl')).open('a', encoding='utf8', newline='\n') as f:
        print(json.dumps(data, separators=(',', ':')), file=f)


def gate(label=''):
    wait = False
    while (m := ram()) < 1536*1024:
        if not wait:
            print('Memory hold', m//1024,'MiB', label, flush=True)
            log('memory',[time.time(), 'hold', label, m])
        wait = True
        time.sleep(20)
    if label or wait:
        log('memory',[time.time(), 'start', label, m])
        print('Available',m//1024,'MiB',label,flush=True)
    return m


def git(folder,*args):
    return sp.check_output(['git','-C',folder,'-c','user.name=BountyRunner',
                            '-c','user.email=bounty@local.invalid',*args]).decode().strip()


def record(path, data):
    path.write_text(json.dumps(data, indent=2)+'\n', encoding='utf8', newline='\n')


def files():
    assert git(FREEZE,'rev-parse','HEAD') == '687c4963244f418ee133fd211b1a93f9d654c125'
    meta = json.loads(git(FREEZE,'show','HEAD:evidence/kenkencage.json'))
    assert git(BASE,'rev-parse','HEAD') == meta['commit']
    for name,info in meta['files'].items():
        assert sha((BASE/name).read_bytes()) == info['sha256']
    cases = json.loads(git(FREEZE,'show','HEAD:evidence/cases.json'))
    tests = {}
    for group in ['fixed','boundary','holdout']:
        for row in cases[group]:
            name = row['name']
            src = FREEZE/'cases'/name
            data = (src/'input'/(name+'.in')).read_bytes()
            ref = (src/'output'/(name+'.out')).read_bytes()
            assert sha(data) == row['input'] and sha(ref) == row['output']
            assert len(ref.splitlines()) == row['count'] == int(data.splitlines()[0])
            tests[name] = (data,ref)
    assert len(tests) == 30 and sum(len(b.splitlines()) for a,b in tests.values()) == 1124
    return tests


def setup():
    manifest = (KIT/'kit.json').read_bytes()
    assert sha(manifest) == '6d276515130b0b1153f1277433ee56019e9894eea3eb8a00b7d002d1853d87d4'
    for row in json.loads(manifest)['files']:
        with (KIT/row['path']).open('rb') as f:
            assert hashlib.file_digest(f,'sha256').hexdigest() == row['sha256']
    assert len(json.loads(manifest)['files']) == 17
    for name,(data,ref) in tests.items():
        if (KIT/'examples/input'/(name+'.in')).exists():
            assert data == (KIT/'examples/input'/(name+'.in')).read_bytes()
            assert ref == (KIT/'examples/reference'/(name+'.out')).read_bytes()
    (LAB/NULL/'main.py').write_bytes(b'pass\n')
    base = (BASE/'main.py').read_text()
    arms = {'base':base, **runpy.run_path(str(HERE/'variants.py'))['variants'](base)}
    labels = [chr(65+i) for i in range(len(arms))]
    key = LAB/'mapping.json'
    if not key.exists():
        random.SystemRandom().shuffle(labels)
        record(key,dict(zip(labels,arms)))
    mapping = json.loads(key.read_bytes())
    assert set(mapping.values()) == set(arms)
    for label,version in sorted(mapping.items()):
        path = LAB/label
        path.mkdir(exist_ok=True)
        if version == 'base':
            assert not git(BASE,'status','--porcelain')
            continue
        for filename in ['.gitattributes','LICENSE','build.py','domains.txt']:
            (path/filename).write_bytes((BASE/filename).read_bytes())
        (path/'main.py').write_text(arms[version], encoding='utf8', newline='\n')
        if not (path/'.git').exists():
            git(path,'init','-q','-b','evaluation')
            git(path,'config','core.autocrlf','false')
        git(path,'add','.gitattributes','LICENSE','build.py','domains.txt','main.py')
        if git(path,'status','--porcelain'):
            git(path,'-c','commit.gpgsign=false','commit','-qm','Local solver experiment '+label)
        assert not git(path,'status','--porcelain')
        assert sum(len((path/name).read_bytes()) for name in git(path,'ls-files').splitlines()) <= 1048576
    print('Manifest 17/17 and 30 reference pairs verified. Anonymous arms',sorted(mapping),flush=True)


def prepare_columns(shapes):
    gate('shape table' if shapes else 'column table')
    path = LAB/('F' if shapes else 'E')
    path.mkdir(exist_ok=True)
    for filename in ['.gitattributes','LICENSE']:
        (path/filename).write_bytes((BASE/filename).read_bytes())
    if shapes:
        main = runpy.run_path(str(HERE/'variants.py'))['shapes']()
        (path/'main.py').write_text(main,encoding='ascii',newline='\n')
        (path/'build.py').write_bytes((HERE/'shapes_build.py').read_bytes())
    else:
        for name,target in [('columns','main'), ('columns_build','build')]:
            (path/(target+'.py')).write_bytes((HERE/(name+'.py')).read_bytes())
    sp.run([sys.executable,'-P','-s','build.py'],cwd=path,check=True)
    fields = iter((BASE/'domains.txt').read_bytes().split())
    original = dict(zip(fields,fields))
    tokens = (path/'domains.txt').read_bytes().split(b'\t')
    table = dict(zip(tokens[::2],tokens[1::2],strict=True))
    assert len(table)*2==len(tokens)==2*len(original)==4332
    for key,rows in original.items():
        size = key[1]-48
        slot = key[:1]+key[2:3]+b' '+key[3:]+b' '+key[1:2]
        cols = [rows[i::size] for i in range(size)]
        if shapes and size>=4 and len(cols[0])>=64:
            codes = []
            for values in zip(*cols):
                a,b,d,e = values[:4]
                codes.append((a==b)+2*(a==d)+4*(a==e)+8*(b==d)+16*(b==e)+32*(d==e))
            cols.append(bytes(48+x for x in codes))
            if size==5:
                codes = [(x==t)+2*(y==t)+4*(z==t)+8*(w==t) for x,y,z,w,t in zip(*cols[:5])]
                cols.append(bytes(48+x for x in codes))
        assert table[slot] == b' '.join(cols)+b'\n'
    if not (path/'.git').exists():
        git(path,'init','-q','-b','evaluation')
        git(path,'config','core.autocrlf','false')
    git(path,'add','.gitattributes','LICENSE','build.py','domains.txt','main.py')
    if git(path,'status','--porcelain'):
        git(path,'-c','commit.gpgsign=false','commit','-qm','Equality flags' if shapes else 'Column-oriented domains')
    assert not git(path,'status','--porcelain')
    assert sum(len((path/name).read_bytes()) for name in git(path,'ls-files').splitlines())<=1048576


def solver(label):
    slot = aliases.get(label,label)
    return BASE if mapping.get(slot)=='base' else LAB/slot


def timed(label, name, tag, alt=False):
    free = gate()
    path = solver(label)
    folder = LAB/'runs'/tag/name
    inp = folder/'i'
    out = folder/label
    inp.mkdir(parents=True,exist_ok=True)
    out.mkdir(exist_ok=True)
    assert not list(out.iterdir()),out
    data, expected = tests[name]
    f = 'grid' if alt else 'test'
    (inp/(f+'.in')).write_bytes(data)
    env = dict(os.environ, MAKEFUN_BOT_DIR=str(path), MAKEFUN_INPUT_DIR=str(inp),
               MAKEFUN_OUTPUT_DIR=str(out))
    start = clock()
    with sp.Popen([sys.executable,'-P','-s',str(path/'main.py')],env=env,
                  cwd=LAB/('scratch' if alt else 'run'),stdin=sp.DEVNULL,
                  stdout=sp.PIPE,stderr=sp.PIPE) as p:
        stdout,stderr=p.communicate(timeout=10)
        elapsed = clock()-start
        assert p.returncode == 0 and not stdout and not stderr,(label,name,stderr)
        h=c.c_void_p(int(p._handle))
        values = [c.c_uint64() for _ in range(4)]
        assert K.GetProcessTimes(h, *map(c.byref,values))
        cpu = 100*(values[2].value + values[3].value)
        cycles = c.c_uint64()
        assert K.QueryProcessCycleTime(h,c.byref(cycles))
        ws = (c.c_uint64*10)()
        ws[0] = c.sizeof(ws)
        assert c.windll.psapi.GetProcessMemoryInfo(h,ws,c.sizeof(ws))
    if label != NULL:
        file = out/(f+'.out')
        assert list(out.iterdir()) == [file] and file.read_bytes() == expected,(name,label)
    assert elapsed < 1_300_000_000,(label,name,elapsed)
    return [cpu,elapsed,cycles.value,ws[1],free]


def exact(labels,tag):
    totals = {}
    for i,name in enumerate(tests):
        order = labels[i%len(labels):] + labels[:i%len(labels)]
        row = {arm:timed(arm,name,tag,tag.endswith('2')) for arm in order}
        log(tag,[name,len(tests[name][1].splitlines()),row])
        for arm in order:
            totals[arm] = totals.get(arm,0)+len(tests[name][1].splitlines())
    print(tag,totals,flush=True)


def warm(labels,tag,reps,blocks):
    funcs = {a: runpy.run_path(str(solver(a)/'main.py'))['solve'] for a in labels}
    groups = [list(tests)[:10],list(tests)[10:13],list(tests)[13:17],
              list(tests)[17:27],list(tests)[27:]]
    for a in labels:
        gate()
        for data,ref in tests.values():
            assert funcs[a](data)==ref
    for i in range(blocks):
        order = labels[i%len(labels):] + labels[:i%len(labels)]
        rows = {}
        for a in order:
            call = funcs[a]
            rows[a] = []
            for group in groups:
                series = [tests[k][0] for k in group]*reps
                refs = [tests[k][1] for k in group]*reps
                gate()
                wall = cpu = 0
                for start in range(0,len(series),2*len(group)):
                    gate()
                    chunk=series[start:start+2*len(group)]
                    t0,t1=clock(),time.process_time_ns()
                    outputs = [call(d) for d in chunk]
                    cpu += time.process_time_ns()-t1
                    wall += clock()-t0
                    assert outputs == refs[start:start+len(chunk)]
                rows[a].append([cpu/reps,wall/reps])
        log(tag,rows)
        print(tag,i, {a:[round(sum(x[j] for x in rows[a])/1e6,2) for j in (0,1)] for a in rows},flush=True)


def grade(labels,tag):
    home = LAB/'local-home'
    home.mkdir(exist_ok=True)
    env = dict(os.environ, HOME=str(home),USERPROFILE=str(home), APPDATA=str(home/'appdata'),
               LOCALAPPDATA=str(home/'local'), CODEX_HOME=str(home/'codex'),
               UV_THREADPOOL_SIZE='1', NODE_OPTIONS='--v8-pool-size=1',
               PATH=str(ROOT/'kenkencage-astra-20261226/bin')+';'+os.environ['PATH'])
    for a in labels:
        gate('public '+a)
        path=solver(a)
        rev=git(path,'rev-parse','HEAD')
        assert not git(path,'status','--porcelain')
        p=sp.run(['node','cli/makefun.mjs','grade-local','--kit','.','--bot',path,
                  '--commit',rev,'--driver','process','--json'],env=env,cwd=KIT,
                 stdin=sp.DEVNULL,capture_output=True)
        (LAB/(tag+a+'.out')).write_bytes(p.stdout)
        (LAB/(tag+a+'.err')).write_bytes(p.stderr)
        assert p.returncode==0,(a,p.stderr,p.stdout[:500])
        j=json.loads(p.stdout)
        scores=j['result']['performance']['scores']
        assert j['valid'] and not j['bot']['dirty'] and j['bot']['commit']==rev and j['l1']['reproduced']
        assert scores==dict(passed=1,score=100,tests_passed=3,tests_total=3)
        log(tag,[a,rev,scores,j['valid'],j['l1']['reproduced'],j['bot']['dirty']])
        print(a,scores,flush=True)


def cold(labels,tag,blocks,count):
    assert len(labels) in (2,6)
    orders=list(itertools.permutations(labels+[NULL]))
    rng=random.Random(20261227)
    for b in range(blocks):
        if b%6==0:
            rng.shuffle(orders)
        order=orders[b%6]
        for r in range(7):
            gate('block %s round %s'%(b,r))
            rows={}
            shift = r%len(order)
            for a in order[shift:]+order[:shift]:
                rows[a]=[timed(a,name,f'{tag}-{b}-{r}') for name in list(tests)[:count]]
            log(tag,[b,r,rows])


def shuffle_check(labels,tag):
    rng = random.Random(20261227)
    fns = {a:runpy.run_path(str(solver(a)/'main.py'))['solve'] for a in labels}
    for name in list(tests)[10:13]:
        data,reference = tests[name]
        for r in range(12):
            gate()
            it = iter(data.splitlines())
            lines = [next(it)]
            for _ in range(int(lines[0])):
                header = next(it)
                lines.append(header)
                cages = []
                for _ in range(int(header.split()[1])):
                    op,t,m,*coords = next(it).split()
                    cells = list(zip(coords[::2],coords[1::2]))
                    rng.shuffle(cells)
                    cages.append(b' '.join([op,t,m,*itertools.chain.from_iterable(cells)]))
                rng.shuffle(cages)
                lines.extend(cages)
            sample = b'\n'.join(lines)+b'\n'
            for label,fn in fns.items():
                assert fn(sample)==reference,(label,name,r)
            log(tag,[name,r,int(lines[0]),sha(sample),sha(reference),labels])
    print('708 permutations per program',flush=True)


def reveal(labels,tag):
    meta = {}
    for a in labels:
        path = solver(a)
        files = {name:dict(sha256=sha((path/name).read_bytes()),bytes=(path/name).stat().st_size)
                 for name in git(path,'ls-files').splitlines()}
        assert len(files)==5 and not git(path,'status','--porcelain')
        meta[a]=dict(version=mapping.get(aliases[a],'columns' if aliases[a]=='E' else 'shapes'),commit=git(path,'rev-parse','HEAD'),
                     tree=git(path,'rev-parse','HEAD^{tree}'),files=files,
                     total=sum(item['bytes'] for item in files.values()))
    record(RESULTS/(tag+'.json'),meta)
    print({a:v['version'] for a,v in meta.items()})


if __name__ == '__main__':
    mode,*args=sys.argv[1:]
    try:
        gate(mode)
        tests=files()
        if mode=='setup':
            setup()
        else:
            mapping=json.loads((LAB/'mapping.json').read_bytes())
            tag,arms,*extra=args
            assert not (RESULTS/(tag+'.jsonl')).exists()
            if not (LAB/'aliases.json').exists():
                prepare_columns(False)
                prepare_columns(True)
                shuffled=list('ABCDEF')
                random.SystemRandom().shuffle(shuffled)
                record(LAB/'aliases.json',dict(zip('ABCDEF',shuffled)))
            aliases=json.loads((LAB/'aliases.json').read_bytes())
            labels=sorted(aliases) if arms=='all' else list(arms)
            if mode=='warm':
                warm(labels,tag,*map(int,extra))
            elif mode=='cold':
                cold(labels,tag,*map(int,extra))
            elif mode=='exact':
                exact(labels,tag)
            elif mode=='grade':
                grade(labels,tag)
            elif mode=='shuffle':
                shuffle_check(labels,tag)
            elif mode=='reveal':
                reveal(labels,tag)
            else:
                raise ValueError(mode)
    finally:
        ram()
        log('memory',[time.time(),'end',mode,state])
        print('KiB',state,flush=True)
