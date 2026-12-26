"""Independent review runner, Python 3.13 on Windows. No solver edits."""
import ctypes as C
import csv
import hashlib
import itertools
import json
import math
import os
from pathlib import Path
import random
import subprocess as sp
import sys
import time

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
BASE = "2a2607ce55dcdc8e6c15cc9958ac96d8ccc5181c"
REPO = Path(os.environ.get("TSP_SOURCE", ROOT if (ROOT/".git").exists() else ROOT.parent/"tsp-build"))
KIT = Path(os.environ.get("TSP_KIT", ROOT.parent/"tsp-astra-20261226"/"kit")).resolve()
OUT = Path(os.environ.get("TSP_OUT", HERE/"rerun")).resolve()
OUT.mkdir(exist_ok=True, parents=True)
SCR = OUT/"scratch"
SCR.mkdir(exist_ok=True)
k = C.WinDLL("kernel32", use_last_error=True)
proc = C.c_void_p(-1)
cpu = int(os.environ.get("TSP_CPU", "18"))
if not k.SetProcessAffinityMask(proc, C.c_size_t(1 << cpu)):
    raise C.WinError(C.get_last_error())
assert sys.version_info[:2] == (3,13) and __debug__
def gate():
    info = (C.c_uint64*8)()
    info[0] = 64
    while True:
        assert k.GlobalMemoryStatusEx(C.byref(info))
        ram = info[2] >> 20
        if ram >= 1536:
            return ram
        print("Paused, available MiB", ram, flush=True)
        time.sleep(10)

def get(name):
    return sp.check_output(["git","-C",REPO,"cat-file","blob",BASE+":"+name])

def sha(b):
    return hashlib.sha256(b).hexdigest()

def save(name, obj):
    (OUT/name).write_text(json.dumps(obj, indent=2, ensure_ascii=False)+"\n", encoding="utf-8", newline="\n")

def pack(ds):
    lines = [str(len(ds))]
    assert 1 <= len(ds) <= 32
    for d in ds:
        n = len(d)
        assert 3 <= n <= 16 and all(len(row)==n for row in d)
        assert all(d[i][i] == 0 for i in range(n))
        assert all(type(x) is int and 0<=x<=1000000 and d[j][i]==x
                   for i,row in enumerate(d) for j,x in enumerate(row))
        lines.append(str(n))
        lines.extend(" ".join(map(str,row)) for row in d)
    return ("\n".join(lines)+"\n").encode()

def answers(v):
    return b"".join(b"%d\n" % x for x in v)

# Full subset DP ending at j, no pruning and no use of the candidates' bounds.
def reference(d):
    m = len(d)-1
    dp = [None]*(1<<m)
    for mask in range(1, 1 << m):
        xs = [i for i in range(1,m+1) if mask & (1<<(i-1))]
        row = dp[mask] = [None]*(m+1)
        for j in xs:
            prev = dp[mask ^ (1 << (j-1))]
            if prev is None:
                row[j] = d[0][j]
            else:
                best = math.inf
                for i in xs:
                    if i != j:
                        dist = prev[i] + d[i][j]
                        if dist < best:
                            best = dist
                row[j] = best
    return min(dp[-1][j] + d[j][0] for j in range(1,m+1))

def brute(d):
    return min(sum(d[u][v] for u,v in zip((0,)+seq,seq+(0,)))
               for seq in itertools.permutations(range(1,len(d))))

def extra():
    # Fixed, solver-independent holdout. Do not claim the organizer's tuning.
    r = random.Random(202612270429)
    def matrix(n, kind):
        pts = [(r.randrange(80000),r.randrange(80000)) for _ in range(n)]
        d = [[0]*n for _ in range(n)]
        for i,(x,y) in enumerate(pts):
            for j,(u,v) in enumerate(pts[:i]):
                if kind=="light": w = r.randint(1,10)
                elif kind=="tiny": w = r.randint(0,2)
                elif kind=="heavy": w = r.randint(900000,1000000)
                elif kind=="plane": w = round(math.hypot(x-u,y-v))
                elif kind=="clump": w = round(math.hypot(x//30-u//30+200000*(i%4-j%4),y//30-v//30))
                elif kind=="line": w = abs(x-u)
                elif kind=="tree":
                    if not j:
                        p = r.randrange(i)
                        edge = r.randrange(50000)
                    w = edge+d[p][j]
                elif kind=="flat": w = 812345
                elif kind=="ring": w = 0 if i-j in (1,n-1) else r.randint(1,999999)
                elif kind=="skew": w = int((i<n//2+1)==(j<n//2+1))*800000 + r.randrange(100)
                else: w = r.randint(0,1000000)
                d[i][j] = d[j][i] = w
        order = list(range(n))
        r.shuffle(order)
        return [[d[i][j] for j in order] for i in order]
    kinds = ["heavy","plane","light","random","clump","random","light","heavy","random","tiny","line","tree","flat","ring"]
    rows = [[16],[16,14,13,12,8,6,3],[16,13,11,10,8,4],[16,14,13,12,11,9,7,4],
            [15,14,13,11,9,6,5,4],[15,14,12,11,10,8,6,5,4,3],[14,14,12,11,9,8,7,6,5,4,3],
            [14,13,11,8,5,4],[13,12,11,9,6,3],[12,11,10,9]+[3+i%8 for i in range(28)]]
    for i,ns in enumerate(rows):
        yield "t"+str(i), [matrix(n,kinds[i] if j==0 else kinds[(j+5*i)%len(kinds)]) for j,n in enumerate(ns)]
    for n in (14,15,16):
        yield "stress"+str(n), [matrix(m,"skew") for m in [n]+[14]*31]

def sources():
    raw = {f"{i}{a}":get(f"evidence/blind/pair{i}/{a}.py") for i in [1,2,3] for a in "XY"}
    assert raw["1Y"]==raw["2X"]==raw["3X"] and len(set(raw.values()))==4
    return {a:raw[a] for a in ["1Y","1X","2Y","3Y"]}

def compile_solve(code):
    ns = {"__name__":"review"}
    exec(compile(code,"main.py","exec"),ns)
    return ns["solve"]

def verify_kit():
    meta = json.loads((KIT/"kit.json").read_bytes())
    for f in meta["files"]:
        raw = (KIT/f["path"]).read_bytes()
        assert len(raw)==f["size"] and sha(raw)==f["sha256"]
    save("kit.json",meta)
    # Capture selected unedited lines with the original numbering in a separate index.
    lines = (KIT/"RULES.txt").read_bytes().splitlines(keepends=True)
    ranges = [(1,69),(103,109)]
    (OUT/"rules-excerpts.txt").write_bytes(b"".join(b"".join(lines[lo-1:hi]) for lo,hi in ranges))
    return len(meta["files"])

def exact():
    print("RAM MiB",gate(),"kit files",verify_kit(),flush=True)
    src = sources()
    funcs = {a:compile_solve(b) for a,b in src.items()}
    inp = get("evidence/build/oracle.json")
    tests = json.loads(inp)
    assert len(tests)==50 and sum(len(ds) for ds,v in tests.values())==434
    fresh = dict(extra())
    known = {}
    out = {"python":sys.version,"cpu":cpu,"base":BASE,"oracle_sha256":sha(inp),
           "sha256":{a:sha(b) for a,b in src.items()},"tests":known}
    for name in [*tests,*fresh]:
        ds,ys = tests[name] if name in tests else (fresh[name],None)
        data = pack(ds)
        vals = []
        for d in ds:
            gate()
            value = reference(d)
            if len(d)<=8:
                assert value==brute(d)
            vals.append(value)
        expected = answers(vals)
        if ys is not None:
            assert vals==ys
        if name in ("ex1-brief","p1-practice"):
            assert data==(KIT/f"examples/input/{name}.in").read_bytes()
            assert expected==(KIT/f"examples/reference/{name}.out").read_bytes()
        for a,f in funcs.items():
            gate()
            assert f(data)==expected and f(data)==expected,(name,a)
        known[name] = dict(n=list(map(len,ds)),values=vals,input_sha256=sha(data),output_sha256=sha(expected),
                           brute=sum(len(d)<=8 for d in ds),checked_twice=list(funcs))
        print(name, len(ds), "OK", flush=True)
    save("exact.json",out)

def corpus():
    doc = json.loads((OUT/"exact.json").read_bytes())
    assert doc["sha256"]=={a:sha(b) for a,b in sources().items()}
    data = json.loads(get("evidence/build/oracle.json"))
    data.update({name:(ds,None) for name,ds in extra()})
    files = {}
    for name,(ds,_) in data.items():
        test = doc["tests"][name]
        b,expect = pack(ds),answers(test["values"])
        assert (sha(b),sha(expect))==(test["input_sha256"],test["output_sha256"])
        files[name] = (b,expect,{16:1900,15:1000}.get(max(map(len,ds)),800))
    return files

if __name__=="__main__" and sys.argv[1]=="exact":
    exact()

def prepare(src,files):
    for arm,raw in src.items():
        bot = SCR/arm
        bot.mkdir(exist_ok=True)
        (bot/"main.py").write_bytes(raw)
        assert (bot/"main.py").read_bytes()==raw
    for name,(data,_,_) in files.items():
        ip = SCR/name
        ip.mkdir(exist_ok=True)
        (ip/(name+".in")).write_bytes(data)
        assert len(list(ip.iterdir()))==1

def groups(files):
    base = list(files)
    return {"s":base[2:12],"h":base[40:50],"t":base[50:60],
            "extra":base[:2]+base[12:40],"stress":base[60:63],"mix0":["mix0"]}

def mixed():
    catalog = json.loads(get("evidence/build/oracle.json"))
    rng = random.Random(93)
    batch = []
    for ds,ys in catalog.values():
        for d,y in zip(ds,ys):
            n = len(d)
            order = list(range(n))
            rng.shuffle(order)
            batch += [(d,y),([[d[i][j] for j in order] for i in order],y)]
            if max(map(max,d)) < 1000000:
                batch.append(([[x+int(i!=j) for j,x in enumerate(row)] for i,row in enumerate(d)],y+n))
    batch.append(batch[0])
    rng.shuffle(batch)
    return {f"mix{i}":tuple(zip(*batch[i:i+32])) for i in range(0,len(batch),32)}

def mixfile():
    ds,v = mixed()["mix0"]
    data,expected = pack(ds),answers(v)
    assert [sha(data),sha(expected)]==json.loads(get("evidence/build/hashes.json"))["mix0"]
    return data,expected,{16:1900,15:1000}.get(max(map(len,ds)),800)

def extended():
    tests = json.loads(get("evidence/build/oracle.json"))
    src = sources()
    combos = mixed()
    book = json.loads(get("evidence/build/hashes.json"))
    assert len(book)==len(tests)+len(combos)
    for name,(ds,ys) in {**tests,**combos}.items():
        assert [sha(pack(ds)),sha(answers(ys))]==book[name]
    records = {}
    for a,code in src.items():
        gate()
        ns = {"__name__":"review"}
        exec(compile(code,"main.py","exec"),ns)
        for name,(ds,ys) in combos.items():
            gate()
            assert ns["solve"](pack(ds))==answers(ys)
        calls = []
        def tracer(frame,event,arg):
            if event=="call" and frame.f_code is ns["visit_code"]:
                # Inject one search overflow through the trace API. No source edit.
                raise OverflowError
            return None
        ns["visit_code"] = next(x for x in ns["tour"].__code__.co_consts if getattr(x,"co_name",None)=="visit")
        def prof(frame,event,arg):
            if event=="call" and frame.f_code is ns["halfway"].__code__:
                calls.append(1)
        forced = []
        for name in ["force0","force18"]:
            for d,v in zip(*tests[name]):
                gate()
                calls.clear()
                sys.setprofile(prof)
                sys.settrace(tracer)
                try:
                    actual = ns["tour"](d)
                finally:
                    sys.settrace(None)
                    sys.setprofile(None)
                assert actual==v and len(calls)==1
                forced.append(actual)
        natural = {}
        for name,(ds,ys) in {**tests,**{k:(v,None) for k,v in extra()}}.items():
            gate()
            calls.clear()
            sys.setprofile(prof)
            try:
                result = ns["solve"](pack(ds))
            finally:
                sys.setprofile(None)
            assert result==answers(json.loads((OUT/"exact.json").read_bytes())["tests"][name]["values"])
            natural[name] = len(calls)
        records[a] = dict(mixes=len(combos),mixed_values=sum(len(ds) for ds,ys in combos.values()),
                          forced=forced,natural_halfway_calls=natural)
        print(a,len(forced),records[a]["mixed_values"],sum(natural.values()),flush=True)
    save("extended.json",records)

class Memory(C.Structure):
    _fields_ = [("cb",C.c_uint32),("faults",C.c_uint32)]+[(f"m{i}",C.c_size_t) for i in range(8)]

def mem(handle):
    m = Memory()
    m.cb = C.sizeof(m)
    if not k.K32GetProcessMemoryInfo(handle,C.byref(m),m.cb):
        raise C.WinError(C.get_last_error())
    return m.m0,m.m7 # peak working set, peak pagefile usage

def cycles(handle):
    val = C.c_uint64()
    assert k.QueryProcessCycleTime(handle,C.byref(val))
    return val.value

def cold_one(arm,name,files,serial):
    ip,bot = SCR/name,SCR/arm
    output = SCR/"runs"/str(serial)
    output.mkdir(exist_ok=False,parents=True)
    env = dict(os.environ, MAKEFUN_INPUT_DIR=str(ip), MAKEFUN_OUTPUT_DIR=str(output),
               MAKEFUN_BOT_DIR=str(bot), TMP=str(SCR), TEMP=str(SCR))
    ram = gate()
    start = time.perf_counter_ns()
    with sp.Popen([sys.executable,"-P","-s",bot/"main.py"],stdin=sp.DEVNULL, stdout=sp.DEVNULL,
                  cwd=SCR,env=env,creationflags=sp.CREATE_NO_WINDOW) as child:
        handle = C.c_void_p(int(child._handle))
        rc = child.wait()
        wall = time.perf_counter_ns()-start
        tick = (C.c_uint64*4)()
        assert k.GetProcessTimes(handle,*[C.byref(tick,i*8) for i in range(4)])
        us = (tick[2]+tick[3])/10
        clocks = cycles(handle)
        peak,commit = mem(handle)
    assert rc==0 and peak>0
    if arm!="null":
        assert (output/(name+".out")).read_bytes()==files[name][1],(serial,name,arm)
        assert len(list(output.iterdir()))==1
    else:
        assert not list(output.iterdir())
    return us,wall/1000,clocks,peak,commit,ram

def cold(mode):
    files = corpus()
    files["mix0"] = mixfile()
    src = dict(sources(),null=b"pass\n")
    prepare(src,files)
    schedule = groups(files)
    if mode=="cold":
        del schedule["mix0"]
    if mode=="mix":
        schedule = {"mix0":["mix0"]}
    if mode=="smoke":
        schedule = {"smoke":["ex1-brief","s1","split14","p1-practice","stress14"]}
    # Latin shifts over each heat. Each timed arm occupies each position once.
    rng = random.Random(63917)
    idx = 0
    with (OUT/(mode+".csv")).open("x",newline="") as f:
        log = csv.writer(f,lineterminator="\n")
        log.writerow(["suite","heat","round","position","arm","file","cap_ms","cpu_us","wall_us","cycles","peak_ws","peak_commit","ram_mib"])
        for suite,names in schedule.items():
            heats = 1 if suite in ("stress","smoke") else 3
            for heat in range(heats):
                order = list(src)
                rng.shuffle(order)
                offsets = list(range(5))
                rng.shuffle(offsets)
                if suite=="smoke":
                    offsets = [0]
                elif suite=="stress":
                    offsets = offsets[:3]
                else:
                    offsets.insert(0,rng.randrange(5))
                for r,x in enumerate(offsets):
                    for pos,arm in enumerate(order[x:]+order[:x]):
                        for name in names:
                            idx += 1
                            result = cold_one(arm,name,files,f"{mode}-{idx}")
                            log.writerow([suite,heat,r,pos,arm,name,files[name][2],*result])
                            if mode=="smoke" or result[1]>files[name][2]*1000:
                                print(arm,name,*result,flush=True)
                    f.flush()
                    print("cold",suite,heat,r,idx,"RAM MiB",gate(),flush=True)

if __name__=="__main__" and sys.argv[1] in ("cold","smoke","mix"):
    cold(sys.argv[1])
if __name__=="__main__" and sys.argv[1]=="extended":
    extended()

def warm():
    import statistics
    files = corpus()
    files["mix0"] = mixfile()
    src = sources()
    funcs = {a:compile_solve(raw) for a,raw in src.items()}
    funcs["null"] = lambda b: None
    rng = random.Random(920784)
    with (OUT/"warm.csv").open("x",newline="") as f:
        log = csv.writer(f,lineterminator="\n")
        log.writerow(["suite","round","position","arm","file","repeat","cpu_us","wall_us","cycles","ram_mib"])
        for suite,names in groups(files).items():
            # One complete pilot per solver to warm code. One common repeat count
            # targets 0.8 s of work per real arm per block. Never change it mid-run.
            pilots = []
            for a in src:
                gate()
                start = time.perf_counter_ns()
                for name in names:
                    assert funcs[a](files[name][0])==files[name][1]
                pilots.append(time.perf_counter_ns()-start)
            reps = max(1, round(800000000/statistics.median(pilots)))
            rounds = 3 if suite=="stress" else 10
            for r in range(rounds):
                if r%5==0:
                    order = list(funcs)
                    offsets = list(range(5))
                    rng.shuffle(order)
                    rng.shuffle(offsets)
                x = offsets[r%5]
                for pos,a in enumerate(order[x:]+order[:x]):
                    solve = funcs[a]
                    for name in names:
                        b,expected,_ = files[name]
                        ram = gate()
                        c0,t0,w0 = cycles(proc),time.process_time_ns(),time.perf_counter_ns()
                        for _ in range(reps):
                            v = solve(b)
                        w,t,c = time.perf_counter_ns()-w0,time.process_time_ns()-t0,cycles(proc)-c0
                        assert v==(None if a=="null" else expected)
                        log.writerow([suite,r,pos,a,name,reps,t/1000,w/1000,c,ram])
                f.flush()
                print("warm",suite,r,reps,"RAM MiB",gate(),flush=True)

def grade():
    """Kit process driver, with its own home and temporary space inside SCR."""
    verify_kit()
    src = sources()
    prepare(src,{})
    env = dict(os.environ,HOME=str(SCR),USERPROFILE=str(SCR),TMP=str(SCR),TEMP=str(SCR))
    env["PATH"] = str(Path(os.environ.get("TSP_BIN",KIT.parent/"bin")).resolve())+os.pathsep+env["PATH"]
    for a in src:
        gate()
        start = time.perf_counter()
        p = sp.run(["node",KIT/"cli/makefun.mjs","grade-local","--kit",KIT,"--bot",SCR/a,"--driver","process"],
                   env=env,cwd=SCR,capture_output=True)
        (OUT/(a+"-grade.json")).write_bytes(p.stdout)
        (OUT/(a+"-grade.err")).write_bytes(p.stderr)
        print(a,p.returncode,round(time.perf_counter()-start,3),p.stdout[:160],p.stderr[:200],flush=True)
        assert p.returncode==0

if __name__=="__main__" and sys.argv[1]=="warm":
    warm()
if __name__=="__main__" and sys.argv[1]=="grade":
    grade()



