"""Independent TSP transfer review, Windows and CPython 3.13. Run only in the serial slot."""
import csv
import ctypes as C
import hashlib
import itertools
import json
import math
import os
from pathlib import Path
import random
import statistics as stats
import subprocess as sp
import sys
import time

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
KIT = ROOT / 'tsp-astra-20261226/kit'
BASE = ROOT / 'tsp-ultra1814'
V = ROOT / 'kt-freeze-final/tsp'
OLD = ROOT / 'tsp-blind-20261227/evidence/review'
HEAD = '558ff3971785f9252dc4cca76c0cc2aa1344e5c8'
PIN = '45df0aaee784ab8542f81ceca970091e01ba1212'
PUBLIC = ['ex1-brief', 'p1-practice']
BOTS = {'V2': V}
OUT = HERE / 'evidence'
SCR = HERE / 'local'
EXE = KIT.parent / 'bin/python3.13.exe'
K = C.WinDLL('kernel32', use_last_error=True)
assert __debug__ and sys.version_info[:2] == (3, 13)
CORE = 26
assert K.SetProcessAffinityMask(C.c_void_p(-1), C.c_size_t(1 << CORE))
for path in (OUT, SCR):
    path.mkdir(exist_ok=True)
os.environ.update(TEMP=str(SCR), TMP=str(SCR), NODE_OPTIONS='--v8-pool-size=1',
                  UV_THREADPOOL_SIZE='1', PATH=str(EXE.parent)+os.pathsep+os.environ['PATH'],
                  GIT_TERMINAL_PROMPT='0', PYTHONHASHSEED='0', TZ='UTC', LANG='C.UTF-8')
min_ram = 1 << 30
ram_log = (OUT/'ram.csv').open('a', newline='', buffering=1)
def sample(label):
    global min_ram
    info = (C.c_uint64 * 8)()
    info[0] = 64
    assert K.GlobalMemoryStatusEx(info)
    mb = info[2] >> 20
    min_ram = min(min_ram, mb)
    print(time.strftime('%Y-%m-%dT%H:%M:%S'), label, mb, sep=',', file=ram_log)
    return mb

def gate(label):
    ram = sample(label)
    if ram < 1536:
        print('Holding', label, ram, 'MiB', flush=True)
        while ram < 1536:
            time.sleep(15 if ram >= 1024 else 60)
            ram = sample(label)
        print('Resuming', label, ram, 'MiB', flush=True)
    return ram

def sha(b):
    return hashlib.sha256(b).hexdigest()

def save(name, data):
    (OUT/name).write_text(json.dumps(data, indent=2)+'\n', newline='\n')

def git(path, *args):
    return sp.check_output(['git', '-C', path, *args])

def sources():
    assert git(BASE,'rev-parse','HEAD').decode().strip() == HEAD
    assert git(V,'rev-parse','HEAD').decode().strip() == PIN
    kit = (KIT/'kit.json').read_bytes()
    assert sha(kit) == '8ef7a0608bdb4b652d7d1ba17d9fbdecad9d73faa63b56dab4b6f8dda1546b7e'
    items = json.loads(kit)['files']
    assert len(items) == 15
    for it in items:
        f = KIT / it['path']
        with f.open('rb') as stream:
            assert f.stat().st_size == it['size'] and hashlib.file_digest(stream,'sha256').hexdigest() == it['sha256']
    info = {'kit':sha(kit), 'kit_files':len(items), 'branch':HEAD, 'core':CORE, 'python':sys.version,
            'node':sp.check_output(['node','-v']).decode().strip(), 'sources':{}}
    for name in ('V2', 'Balance', 'Exchange', 'Lanes'):
        code = git(V,'show',PIN+':main.py') if name=='V2' else git(BASE,'show',HEAD+':trials/'+name+'.py')
        if name != 'V2':
            BOTS[name] = BASE/'local'/(name+'-'+sha(code)[:12])
        bot = BOTS[name]
        files = ['LICENSE','main.py','verify.py']
        assert not git(bot,'status','--porcelain') and git(bot,'ls-files').decode().splitlines()==files
        for f in files:
            expected = code if f=='main.py' else git(V,'show',PIN+':'+f)
            assert (bot/f).read_bytes() == git(bot,'show','HEAD:'+f) == expected
        info['sources'][name] = dict(commit=git(bot,'rev-parse','HEAD').decode().strip(),
                                     sha256=sha(code), bytes=len(code), lines=len(code.splitlines()))
    save('sources.json',info)
    return info['sources']

def run(args, cwd, label):
    start = gate(label)
    with sp.Popen(args,cwd=cwd,stdin=sp.DEVNULL,stdout=sp.PIPE,stderr=sp.PIPE) as p:
        while True:
            try:
                out, err = p.communicate(timeout=.1)
                break
            except sp.TimeoutExpired:
                sample(label+'-running')
    end = sample(label+'-end')
    print(label, p.returncode, start, end, 'MiB', flush=True)
    assert p.returncode == 0 and not err, (p.returncode,err[-500:],out[-500:])
    return out

def grade(source):
    for name,bot in BOTS.items():
        pin = source[name]['commit']
        args = ['node','cli/makefun.mjs','grade-local','--kit','.','--bot',bot,
                '--commit',pin,'--driver','process','--json']
        raw = run(args,KIT,'grade-'+name)
        (SCR/(name+'-grade.json')).write_bytes(raw)
        j = json.loads(raw)
        assert j['valid'] and j['l1']['reproduced'] and not j['error']
        assert all(m.startswith("node: the server's grader process runs node v26.13.1, this one node v24.19.0.") for m in j['mismatches'])
        assert not j['bot']['dirty'] and j['bot']['commit'] == pin
        perf = j['result']['performance']
        report = {k:j[k] for k in ('valid','l1','result_sha256','mismatches','breakdown','examples','action_log_sha256','notes','driver')}
        report.update(commit=pin,performance=perf,eligibility=j['result']['eligibility'])
        save(name+'-grade.json', report)
        print(name,perf,flush=True)
        assert perf['scores'] == dict(score=100,passed=1,tests_passed=2,tests_total=2)

def verify():
    for name,bot in BOTS.items():
        raw = run([EXE,'-E','-B',bot/'verify.py',KIT/'examples'],bot,'verify-'+name)
        (OUT/(name+'-verify.txt')).write_bytes(raw.replace(b'\r\n',b'\n'))
        print(raw.decode().strip(), flush=True)

def pack(ds):
    assert 1<=len(ds)<=32
    lines = [str(len(ds))]
    for d in ds:
        n = len(d)
        assert 3<=n<=16 and all(len(row)==n and not row[i] for i,row in enumerate(d))
        assert all(type(x)==int and 0<=x<=1000000 and x==d[j][i] for i,row in enumerate(d) for j,x in enumerate(row))
        lines.append(str(n))
        lines.extend(' '.join(map(str,row)) for row in d)
    return ('\n'.join(lines)+'\n').encode()

def oracle(d):
    # Full subset DP. Each row contains paths with exactly the indicated nonzero cities.
    n = len(d)
    bits = [(1<<(j-1), j) for j in range(1,n)]
    table = [None]*(1<<(n-1))
    for mask in range(1,len(table)):
        active = [(b,j) for b,j in bits if b & mask]
        row = [10**9]*n
        for bit,j in active:
            prev = table[mask^bit]
            if prev is None:
                row[j] = d[0][j]
                continue
            cost = 10**9
            for other,k in active:
                if k!=j:
                    trial = prev[k]+d[k][j]
                    if trial < cost:
                        cost = trial
            row[j] = cost
        table[mask] = row
    val = min(table[-1][j]+d[j][0] for _,j in bits)
    if n<=8:
        assert val == min(sum(d[a][b] for a,b in zip((0,)+p,p+(0,))) for p in itertools.permutations(range(1,n)))
    return val

def locked():
    old = (OLD/'review.py').read_bytes()
    assert sha(old)=='c5c35d24c32b0ebfae55c2b7c5ace86ed82bb7ca031bc0c7016d4c6a37592db8'
    scope = dict(random=random,math=math)
    exec(old[old.index(b'def extra()'):old.index(b'def sources()')],scope)
    inp = (ROOT/'tsp-build/evidence/build/oracle.json').read_bytes()
    log = (OLD/'exact.json').read_bytes()
    assert sha(inp)=='06e24c74c2b21781f410030504ac2adc5a09bf876ad82268bb7b853131e9cd80'
    assert sha(log)=='d07bf0839a721cbc7179fc4a2145816ead16d4ab1670742875e903675745b0a0'
    tests = {k:v[0] for k,v in json.loads(inp).items()}
    tests.update(scope['extra']())
    prior = json.loads(log)['tests']
    assert tests.keys()==prior.keys() and len(tests)==63 and sum(map(len,tests.values()))==625
    for key,ds in tests.items():
        assert sha(pack(ds))==prior[key]['input_sha256']
    return tests,prior

def exact():
    cases,prior = locked()
    info = {}
    for key,ds in cases.items():
        values = []
        for d in ds:
            gate('dp-'+key)
            values.append(oracle(d))
        answer = b''.join(b'%d\n'%x for x in values)
        assert values==prior[key]['values'] and sha(answer)==prior[key]['output_sha256']
        data = pack(ds)
        if key in PUBLIC:
            assert data==(KIT/'examples/input'/(key+'.in')).read_bytes()
            assert answer==(KIT/'examples/reference'/(key+'.out')).read_bytes()
        info[key] = dict(n=list(map(len,ds)), values=values, input=sha(data), output=sha(answer))
    save('oracle.json',info)
    print('Independent DP 625/625, brute',sum(n<=8 for item in info.values() for n in item['n']),flush=True)

def screen():
    cases,prior = locked()
    info = json.loads((OUT/'oracle.json').read_bytes())
    for name,bot in BOTS.items():
        namespace = {'__name__':'screen'}
        exec(compile((bot/'main.py').read_bytes(),'main.py','exec'),namespace)
        dp = namespace['halfway']
        calls = []
        def count(d):
            calls.append(len(d))
            return dp(d)
        namespace['halfway'] = count
        result = {}
        for key,ds in cases.items():
            gate(name+'-'+key)
            calls.clear()
            data = pack(ds)
            answer = b''.join(b'%d\n'%i for i in info[key]['values'])
            assert sha(data)==info[key]['input'] and sha(answer)==prior[key]['output_sha256']
            start = time.perf_counter_ns()
            actual = namespace['solve'](data)
            elapsed = time.perf_counter_ns()-start
            assert actual==answer,(name,key,actual,answer)
            result[key] = dict(verified=len(ds),fallback=list(calls),solve_us=round(elapsed/1000))
        # Directly exercise the DP implementation on every forced set and maximum-weight inputs.
        checks = 0
        for key in ['force0','force18','edge']:
            for d,v in zip(cases[key],info[key]['values']):
                gate('direct-'+name)
                assert dp(d)==v
                checks+=1
        save(name+'-screen.json',dict(direct_dp=checks,files=result))
        print(name, '625 verified','direct',checks,'fallback calls',sum(len(r['fallback']) for r in result.values()),flush=True)

def adversarial():
    # Separate deterministic pack. Require all starts of a fixed NN+2-opt heuristic to miss.
    def local(d, root):
        p = [root]
        unseen = set(range(len(d)))-{root}
        while unseen:
            v = min(unseen,key=lambda i:(d[p[-1]][i],i))
            unseen.remove(v)
            p.append(v)
        p.append(root)
        while True:
            gain,i,j = max((d[p[a-1]][p[a]]+d[p[b]][p[b+1]]-d[p[a-1]][p[b]]-d[p[a]][p[b+1]],a,b)
                           for a in range(1,len(d)-1) for b in range(a+1,len(d)))
            if gain<=0:
                return sum(d[i][j] for i,j in zip(p,p[1:]))
            p[i:j+1] = p[i:j+1][::-1]
    r = random.Random(2712272307)
    t = locked()[0]
    result = {}
    for i,n in enumerate([16,16,16,16,15,15,14,14,13,12]):
        tail = t['t'+str(i)][1:]
        if i==9:
            # Last file has no deliberately difficult graph.
            result[str(i)] = dict(matrices=t['t9'],values=[oracle_small(x) for x in t['t9']])
            continue
        lo,hi = [(0,1000000),(900000,1000000),(1,10)][i%3]
        best = 0
        for attempt in range(1,101):
            gate('hard-'+str(i))
            d = [[0]*n for _ in range(n)]
            for a in range(n):
                for b in range(a):
                    d[a][b] = d[b][a] = r.randint(lo,hi)
            upper = min(local(d,v) for v in range(n))
            exact_cost = oracle(d)
            if upper>exact_cost:
                best=upper
                break
        assert best>exact_cost
        result[str(i)] = dict(matrices=[d]+tail, values=[exact_cost]+[oracle_small(x) for x in tail],
                              attempts=attempt, best_local=best)
        print('NN+2opt miss',i,attempt,best,exact_cost,flush=True)
    save('fresh.json',result)

def oracle_small(d):
    gate('tail')
    return oracle(d)

def cold():
    datasets,previous = locked()
    info = json.loads((OUT/'oracle.json').read_bytes())
    cases = {k:(v,info[k]['values']) for k,v in datasets.items()}
    fresh = json.loads((OUT/'fresh.json').read_bytes())
    cases.update({'q'+k:(v['matrices'],v['values']) for k,v in fresh.items()})
    groups = {'public':PUBLIC}
    groups.update({g:[g+str(i) for i in range(10)] for g in 'shtq'})
    groups['stress'] = ['stress14','stress15','stress16']
    control = SCR/'main.py'
    control.write_text("import os\nfor f in os.listdir(os.environ['MAKEFUN_INPUT_DIR']):\n"
                       "    open(os.environ['MAKEFUN_OUTPUT_DIR']+'/'+f[:-3]+'.out','wb').close()\n")
    programs = {name:bot/'main.py' for name,bot in BOTS.items()}
    programs['null'] = control
    rng = random.Random(202612272027)
    result = []
    for group,keys in groups.items():
        path = OUT/('cold-'+group+'.csv')
        if path.exists() and (OUT/('done-'+group+'.json')).exists():
            continue
        start = gate('cold-'+group)
        print('Cold',group,start,'MiB',flush=True)
        with path.open('w',newline='') as stream:
            writer = csv.writer(stream,lineterminator='\n')
            writer.writerow('round order bot file graphs cap_ms wall_us cpu_us cycles output_sha256'.split())
            for rd in range(1 if group=='stress' else 7):
                names = list(programs)
                rng.shuffle(names)
                for idx,name in enumerate(names):
                    for key in keys:
                        ds,values = cases[key]
                        cap = {16:1900,15:1000}.get(max(map(len,ds)),800)
                        answer = b'' if name=='null' else b''.join(b'%d\n'%x for x in values)
                        folder = SCR/group/key
                        inp = folder/'in'
                        dest = folder/str(rd)/name
                        inp.mkdir(exist_ok=True,parents=True)
                        dest.mkdir(exist_ok=True,parents=True)
                        (inp/'case.in').write_bytes(pack(ds))
                        env = {'MAKEFUN_INPUT_DIR':str(inp),'MAKEFUN_OUTPUT_DIR':str(dest),
                               'MAKEFUN_BOT_DIR':str(programs[name].parent),'PYTHONHASHSEED':'0',
                               'TZ':'UTC','LANG':'C.UTF-8','SYSTEMROOT':os.environ['SYSTEMROOT'],
                               'PATH':os.environ['PATH'],'TEMP':str(SCR),'TMP':str(SCR)}
                        gate('spawn-'+name)
                        t = time.perf_counter_ns()
                        with sp.Popen([EXE,'-P','-s',programs[name]],env=env,cwd=folder,
                                      stdin=sp.DEVNULL,stdout=sp.DEVNULL,stderr=sp.DEVNULL) as p:
                            assert p.wait()==0
                            wall = round((time.perf_counter_ns()-t)/1000)
                            h = C.c_void_p(int(p._handle))
                            a,b,k,u,cy = (C.c_uint64() for _ in range(5))
                            assert K.GetProcessTimes(h,C.byref(a),C.byref(b),C.byref(k),C.byref(u))
                            assert K.QueryProcessCycleTime(h,C.byref(cy))
                        actual = (dest/'case.out').read_bytes()
                        assert actual==answer and len(list(dest.iterdir()))==1, (name,key,rd)
                        writer.writerow([rd,idx,name,key,len(ds),cap,wall,round((k.value+u.value)/10),cy.value,sha(actual)])
                        sample('finish-'+name)
                stream.flush()
        save('done-'+group+'.json',{'start':start,'end':sample('done-'+group)})

def summarize():
    def trimmed(us):
        middle = sorted(us)[1:-1]
        h = len(middle)
        vals = [middle[0],*middle,middle[-1]]
        d = sum((v-stats.mean(vals))**2 for v in vals)/(h*(h-1))
        radius = {3:2.919986,4:2.353363}[h]*math.sqrt(d)
        return [round(stats.mean(middle)),max(15625,round(radius))]
    output = {}
    for g in ['public','s','h','t','q','stress']:
        rows = list(csv.DictReader((OUT/('cold-'+g+'.csv')).open()))
        summary = output[g] = {}
        for name in [*BOTS,'null']:
            group = [r for r in rows if r['bot']==name]
            assert len(group)==(3 if g=='stress' else 14 if g=='public' else 70)
            peak = max(group,key=lambda r:int(r['wall_us'])/int(r['cap_ms']))
            waves = summary[name] = dict(peak=[peak['file'],int(peak['wall_us']),int(peak['cap_ms'])],
                                          misses=sum(int(r['wall_us'])>1000*int(r['cap_ms']) for r in group))
            if g=='stress':
                waves['ms']=[int(r['wall_us'])/1000 for r in group]
                continue
            for kind in ['cpu_us','wall_us','cycles']:
                def total(label,rd):
                    return sum(int(r[kind]) for r in rows if r['bot']==label and int(r['round'])==rd)
                times = [total(name,i) for i in range(1,7)]
                controls = [total('null',i) for i in range(1,7)]
                if kind=='cpu_us':
                    waves['main_net_us'] = trimmed([x-stats.median(controls[:5]) for x in times[:5]])
                    waves['six_net_us'] = trimmed([x-round(stats.median(controls)) for x in times])
                    waves['raw_cpu_us'] = times
                if kind=='wall_us':
                    waves['gross_wall_us'] = trimmed(times)[0]
                if kind=='cycles':
                    waves['gross_cycles'] = trimmed(times)[0]
                    waves['cycle_wins_vs_V2'] = sum(x<total('V2',i) for i,x in enumerate(times,1))
        print(g,[(k,d.get('six_net_us'),d.get('gross_wall_us'),d.get('gross_cycles'),d.get('ms')) for k,d in summary.items()],flush=True)
    save('summary.json', output)

if __name__ == '__main__':
    start = gate('begin')
    print('Start', start, 'MiB', flush=True)
    source = sources()
    for op in sys.argv[1:]:
        gate(op)
        if op=='grade':
            grade(source)
        else:
            {'verify':verify,'exact':exact,'screen':screen,'adversarial':adversarial,'cold':cold,'summarize':summarize}[op]()
    end = sample('end')
    print('MiB start/min/end',start,min_ram,end,flush=True)
