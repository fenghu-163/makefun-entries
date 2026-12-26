"""Offline blind-review harness only, Windows CPython 3.13. Never part of an entry."""
import ctypes as ct
import gc
import hashlib
import heapq
import json
import math
import os
from pathlib import Path
import random
import subprocess
import sys
import time

BASE = Path(__file__).resolve().parent
OUT = BASE / "evidence"
OUT.mkdir(exist_ok=True)
WORK = Path.cwd() / "run"
WORK.mkdir(exist_ok=True)
SHA = "42b8214875cdc216fa8b87c55a76cf211d94de9f"
K = ct.WinDLL("kernel32", use_last_error=True)
K.GetCurrentProcess.restype = ct.c_void_p
mask, machine = ct.c_size_t(), ct.c_size_t()
assert K.GetProcessAffinityMask(ct.c_void_p(K.GetCurrentProcess()), ct.byref(mask), ct.byref(machine))
core = (1 << 6) if mask.value & (1 << 6) else mask.value & -mask.value
assert K.SetProcessAffinityMask(ct.c_void_p(K.GetCurrentProcess()), ct.c_size_t(core))
observations = []


def gate(label):
    status = (ct.c_ulonglong * 8)(64)
    while True:
        assert K.GlobalMemoryStatusEx(ct.byref(status))
        mb = status[2] >> 20
        observations.append(mb)
        if mb >= 1536:
            return mb
        print(time.strftime("%T"), "PAUSE", label, mb, flush=True)
        time.sleep(10)


def emit(name, data):
    (OUT / name).write_text(json.dumps(data, indent=1) + "\n", encoding="ascii")


def load(name):
    return json.loads((OUT / name).read_bytes())


def goal(k):
    return list(range(1, k * k)) + [0]


def adjacent(k, p):
    r, c = divmod(p, k)
    return [i*k+j for i,j in ((r-1,c), (r+1,c), (r,c-1), (r,c+1)) if 0 <= i < k and 0 <= j < k]


def swap(s, i, j):
    t = list(s)
    t[i], t[j] = t[j], t[i]
    return tuple(t)


def reachable(k, b):
    # Relative to the goal, count transpositions by fixing positions, blank included.
    u = [(x-1) % (k*k) for x in b]
    r,c = divmod(b.index(0), k)
    parity = (r+c) % 2
    for i in range(len(u)):
        if u[i] != i:
            j = u.index(i)
            u[i],u[j] = u[j],u[i]
            parity ^= 1
    return parity == 0


def dijkstra3(s, target, w):
    # Two independent tentative distance maps, undirected positive-cost edges.
    ds = [{s:0}, {target:0}]
    qs = [[(0,s)], [(0,target)]]
    best = math.inf
    while qs[0][0][0] + qs[1][0][0] < best:
        side = int(qs[1][0][0] < qs[0][0][0])
        q, d, back = qs[side], ds[side], ds[1-side]
        cost, x = heapq.heappop(q)
        if cost != d[x]:
            continue
        z = x.index(0)
        for j in adjacent(3,z):
            y = swap(x,z,j)
            g = cost + w[x[j]]
            if g < d.get(y, math.inf):
                d[y] = g
                heapq.heappush(q, (g,y))
                if y in back:
                    best = min(best, g + back[y])
    return best


def reverse4(s, target, w, bound=None):
    # Plain A* from goal to input, recomputing the estimate on every relaxation.
    dst = [divmod(s.index(v),4) for v in range(16)]
    m = [[w[v]*(abs(i//4-r)+abs(i%4-c)) for v,(r,c) in enumerate(dst)] for i in range(16)]
    best = {target:0}
    q = [(0,0,target)]
    count = 0
    while q:
        _, neg, u = heapq.heappop(q)
        cost = -neg
        if cost != best[u]:
            continue
        if u == s:
            return cost
        count += 1
        if bound and count > bound:
            return None
        if count % 8192 == 0:
            gate("reverse")
        z = u.index(0)
        for j in adjacent(4,z):
            nc = cost + w[u[j]]
            v = swap(u,z,j)
            if nc < best.get(v, math.inf):
                best[v] = nc
                h = sum(m[i][t] for i,t in enumerate(v))
                heapq.heappush(q,(nc+h,-nc,v))
    raise AssertionError("disconnected")


def exact(k,b,w):
    assert k in (3,4) and sorted(b)==list(range(k*k)) and len(w)==k*k and w[0]==0 and min(w[1:])>=1
    if not reachable(k,b):
        return -1
    if b == goal(k):
        return 0
    return (dijkstra3 if k==3 else reverse4)(tuple(b),tuple(goal(k)),w)


def parse(raw):
    it = iter(raw.splitlines())
    count = int(next(it))
    cases = []
    for _ in range(count):
        k = int(next(it))
        b = []
        for _ in range(k):
            b.extend(map(int, next(it).split()))
        w = [0]+list(map(int,next(it).split()))
        cases.append([k,b,w])
    assert next(it,None) is None
    return cases


def render(cases):
    lines = [str(len(cases))]
    for k,b,w in cases:
        lines.append(str(k))
        lines.extend(" ".join(map(str,b[i:i+k])) for i in range(0,k*k,k))
        lines.append(" ".join(map(str,w[1:])))
    return ("\n".join(lines)+"\n").encode()


def new_files():
    rand = random.Random(84720331)
    edges = []
    for k in (3,4):
        for i in range(k*k):
            b = goal(k)
            z = k*k-1
            while z != i:
                j = z - (k if z//k > i//k else 1)
                b[z], b[j] = b[j], b[z]
                z = j
            w = [0]+[1 if n%2 else 1000 for n in range(1,k*k)]
            edges.append([k,list(b),w])
            a,c = [j for j,x in enumerate(b) if x][:2]
            edges.append([k,list(swap(b,a,c)),w])
    hard = [8,6,7,2,5,4,3,0,1]
    for w in ([1]*8, [1,1,1,1,1,1,1,1000], [999,1,997,2,995,3,993,4], [1000]*8):
        edges.append([3,hard,[0]+w])
    # Same board in different places and at different scales, two widths interleaved.
    edges.extend([edges[0],edges[18],edges[-2],edges[1]])
    files = {"edge":edges}
    skipped = 0
    for k, n, size, steps in [(3,1,81,0),(4,2,8,38),(4,2,8,48)]:
        for part in range(n):
            batch = []
            while len(batch) < size:
                i = len(batch)
                gate("draw")
                b = goal(k)
                if k == 3:
                    rand.shuffle(b)
                    if not reachable(k,b):
                        a,c = [j for j,x in enumerate(b) if x][:2]
                        b[a],b[c] = b[c],b[a]
                else:
                    z, prev = k*k-1, -1
                    for _ in range(steps+i%4):
                        j = rand.choice([p for p in adjacent(k,z) if p != prev])
                        b[z],b[j] = b[j],b[z]
                        z,prev = j,z
                def draw():
                    if i%5<3:
                        return rand.randint(1,(9,20,100)[i%5])
                    if i%5==3:
                        return round(10**rand.uniform(0,3))
                    return rand.randint(50,500) if rand.random()<0.2 else rand.randint(1,5)
                w = [0]+[draw() for _ in range(k*k-1)]
                if k == 4 and any(reverse4(tuple(u),tuple(v),w,30000) is None
                                  for u,v in ((b,goal(4)),(goal(4),b))):
                    skipped += 1
                    continue
                batch.append([k,b,w])
            files[f"r{k}-{steps}-{part}"] = batch
    print("fresh draws above work bound",skipped,flush=True)
    return files


def prepare(src, kit):
    start = gate("prepare")
    def pull(name):
        return subprocess.check_output(["git","-C",src,"show",SHA+":evidence/blind/"+name])
    def get(name):
        return json.loads(pull(name+".json"))
    kit = Path(kit)
    key = json.loads((kit/"kit.json").read_bytes())
    for f in key["files"]:
        path = kit / f["path"]
        assert path.stat().st_size==f["size"] and hashlib.sha256(path.read_bytes()).hexdigest()==f["sha256"]
    public = {}
    for f in sorted((kit/"examples/input").glob("*.in")):
        public[f.stem] = parse(f.read_bytes())
        assert render(public[f.stem]) == f.read_bytes()
    original = get("cases")
    longer = get("longer")
    for i in range(0,len(longer),8):
        original[f"heavy{1+i//8}"] = longer[i:i+8]
    held = get("hold")
    for name,rows in public.items():
        assert held.pop(name) == rows
    groups = {"public": public, "original": original, "held":held, "fresh":new_files()}
    expected = {}
    files = {}
    for label, pack in groups.items():
        for name,rows in pack.items():
            ix = f"{label}_{name}"
            files[ix] = rows
            folder = WORK / ix
            folder.mkdir(exist_ok=True)
            (folder/(name+".in")).write_bytes(render(rows))
            ans = []
            for row in rows:
                gate("exact")
                ans.append(exact(*row))
            expected[ix] = ans
            print(ix,len(ans),"unsolvable",ans.count(-1),"zero",ans.count(0),"minRAM",min(observations),flush=True)
    emit("expected.json",expected)
    for name in public:
        assert encoded(expected["public_"+name]) == (kit / f"examples/reference/{name}.out").read_bytes()
    for label, reference in (("original",get("answers")),("held",get("held"))):
        assert {k:expected["public_"+k] for k in public} | {k:expected[label+"_"+k] for k in groups[label]} == reference
    for who in "AB":
        d = WORK/who
        d.mkdir(exist_ok=True)
        (d/"main.py").write_bytes(pull(who+".py"))
    (WORK/"N").mkdir(exist_ok=True)
    (WORK/"N"/"main.py").write_bytes(b"pass\n")
    emit("oracle.json",dict(ram_start=start, ram_min=min(observations), ram_end=gate("end"), checks=len(observations),
                            affinity=core,kit=key["bundle_sha256"],verified=len(key["files"]),
                            unique=len({str(r) for rows in files.values() for r in rows}),
                            hashes={ix:hashlib.sha256(render(rows)).hexdigest() for ix,rows in files.items()}))
    print("References match",sum(map(len,expected.values())),expected["fresh_edge"][-8:])


def encoded(answers):
    return b"".join(b"%d\n" % x for x in answers)


if __name__ == "__main__" and sys.argv[1]=="prepare":
    prepare(*sys.argv[2:])


def cold_one(who,ix,answer):
    mb = gate("cold")
    name = ix.split("_",1)[1]
    folder = WORK/"out"
    folder.mkdir(exist_ok=True)
    out = folder/(name+".out")
    # Stale bytes can never count as the current run.
    out.write_bytes(b"missing")
    env = dict(os.environ, MAKEFUN_INPUT_DIR=str(WORK/ix), MAKEFUN_OUTPUT_DIR=str(folder),
               MAKEFUN_BOT_DIR=str(WORK/who))
    command = [sys.executable,"-P","-s",str(WORK/who/"main.py")]
    t = time.perf_counter_ns()
    with subprocess.Popen(command,cwd=WORK,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE) as p:
        stdout,stderr = p.communicate()
        wall = (time.perf_counter_ns()-t) / 1e6
        assert p.returncode == 0 and not stdout and not stderr,(ix,who,stderr)
        h = ct.c_void_p(int(p._handle))
        a = (ct.c_ulonglong*4)()
        peak = (ct.c_ulonglong*10)()
        cycles = ct.c_ulonglong()
        assert K.GetProcessTimes(h,*[ct.byref(a,i*8) for i in range(4)])
        assert K.K32GetProcessMemoryInfo(h,peak,ct.sizeof(peak))
        assert K.QueryProcessCycleTime(h,ct.byref(cycles))
        cpu = (a[2]+a[3])/10000
    if who!="N":
        assert out.read_bytes()==encoded(answer),(ix,who)
    return [cpu,wall,peak[1],cycles.value,mb]


def cold(mode,n):
    print("pre-cold",mode,gate("start"),"MB",core,flush=True)
    expected = load("expected.json")
    rng = random.Random(91278)
    ixes = list(expected)
    with (OUT/f"{mode}.csv").open("w",encoding="ascii") as f:
        print("block,round,file,who,cpu_ms,wall_ms,peak_ws_bytes,cycles,available_mib",file=f)
        for block in range(n):
            for r in (range(2) if mode=="qual" else range(6)):
                rng.shuffle(ixes)
                rows = []
                for ix in ixes:
                    num = list(expected).index(ix)
                    order = list("AB" if (num+r+block)%2==0 else "BA")
                    if mode!="qual":
                        order.insert(rng.randrange(3),"N")
                    for who in order:
                        row = [block,r,ix,who,*cold_one(who,ix,expected[ix])]
                        print(*row,sep=",",file=f,flush=True)
                        rows.append(row)
                print("round",block,r,"min MiB",min(observations),
                      {who:[sum(x[4] for x in rows if x[3]==who),
                            round(max(x[5] for x in rows if x[3]==who),2),
                            max(x[6] for x in rows if x[3]==who)] for who in order},flush=True)


if __name__ == "__main__" and sys.argv[1] in ("qual","heat"):
    cold(sys.argv[1],int(sys.argv[2]))


def ticks():
    n = ct.c_uint64()
    assert K.QueryProcessCycleTime(ct.c_void_p(K.GetCurrentProcess()), ct.byref(n))
    return n.value


def warm(n):
    gate("start")
    expected = load("expected.json")
    solvers = {}
    for who in "AB":
        ns = {"__name__":"audit_only"}
        exec(compile((WORK/who/"main.py").read_bytes(),"main.py","exec"),ns)
        solvers[who] = ns["solve"]
    sets = {}
    for ix, answers in expected.items():
        pack,name = ix.split("_",1)
        rows = parse((WORK/ix/(name+".in")).read_bytes())
        label = pack if pack=="public" else "edge" if name=="edge" else pack+str(rows[0][0])
        sets.setdefault(label,[]).extend(zip(rows,answers,strict=True))
    gc.disable()
    rng = random.Random(93902)
    with (OUT/"warm.csv").open("w",encoding="ascii") as f:
        print("group,round,order,who,reps,cpu_ms,wall_ms,cycles,available_mib",file=f)
        for ix,(label,rows) in enumerate(sets.items()):
            def measure(who,reps):
                mb = gate("warm")
                solve = solvers[who]
                t, c, q = time.perf_counter_ns(),time.process_time_ns(),ticks()
                for _ in range(reps):
                    for puzzle,answer in rows:
                        if solve(*puzzle) != answer:
                            raise AssertionError((label,who,puzzle))
                return [(time.process_time_ns()-c)/1e6,(time.perf_counter_ns()-t)/1e6,ticks()-q,mb]
            pilot = [measure(who,1)[1] for who in "AB"]
            reps = min(200,max(1,round(420/(sum(pilot)/2))))
            # Balanced within adjacent pairs of rounds.
            orders = ["AB","BA"]*(n//2)
            for i in range(0,n,2):
                if rng.getrandbits(1):
                    orders[i:i+2] = ["BA","AB"]
            print(label,len(rows),[round(t,2) for t in pilot],reps,min(observations),flush=True)
            for r,order in enumerate(orders):
                for who in order:
                    print(label,r,order,who,reps,*measure(who,reps),sep=",",file=f,flush=True)
            print("end",label,"min MiB",min(observations),flush=True)


if __name__ == "__main__" and sys.argv[1]=="warm":
    warm(int(sys.argv[2]))


def confirm():
    import itertools
    print("pre-confirm",gate("confirm"),flush=True)
    pack = {ix:a for ix,a in load("expected.json").items() if ix.startswith(("public_","held_"))}
    assert len(pack)==10
    rng = random.Random(637108)
    with (OUT/"confirm.csv").open("w",encoding="ascii") as f:
        print("block,round,file,who,cpu_ms,wall_ms,peak_ws_bytes,cycles,available_mib",file=f)
        for block in range(6):
            orders = list(itertools.permutations("ABN"))
            rng.shuffle(orders)
            for r,order in enumerate(orders):
                for who in order:
                    for ix,answers in pack.items():
                        print(block,r,ix,who,*cold_one(who,ix,answers),sep=",",file=f,flush=True)
            print("confirm",block,min(observations),flush=True)


if __name__ == "__main__" and sys.argv[1]=="confirm":
    confirm()


def check_traps():
    from collections import deque
    min_ram = gate("traps")
    solvers = {}
    for who in "AB":
        ns = {"__name__":"audit_only"}
        exec(compile((WORK/who/"main.py").read_bytes(),"main.py","exec"),ns)
        solvers[who] = ns
    data = parse((WORK/"fresh_r3-0-0"/"r3-0-0.in").read_bytes())
    # Among paths of the fewest moves, minimize expense. Find the first strict gap.
    result = {}
    for idx,(_,b,w) in enumerate(data):
        s = tuple(b)
        target = tuple(goal(3))
        q = deque([s])
        best = {s:(0,0)}
        while q:
            u = q.popleft()
            if u==target:
                break
            z = u.index(0)
            depth,cost = best[u]
            for j in adjacent(3,z):
                v = swap(u,z,j)
                alt = (depth+1,cost+w[u[j]])
                if v not in best:
                    q.append(v)
                if alt < best.get(v,(math.inf,math.inf)):
                    best[v] = alt
        a = exact(3,b,w)
        assert a==load("expected.json")["fresh_r3-0-0"][idx]
        if a < best[target][1]:
            result["gap"] = dict(index=idx,tiles=b,costs=w,min_moves=best[target][0],
                                 cheapest_at_min_moves=best[target][1],optimum=a)
            break
    assert "gap" in result
    del best,q
    # Check every directed blank edge at every possible moved tile.
    for k in (3,4):
        first = solvers["B"]["grids"][k][2]
        piece = solvers["B"]["grids"][k][3]
        checks = 0
        for z in range(k*k):
            assert {shift for shift,_,_ in first[z]}=={20+4*j for j in adjacent(k,z)}
            for shift,swaps,following in first[z]:
                j = (shift-20)//4
                assert {t for t,_,_ in following} == {20+4*x for x in adjacent(k,j) if x!=z}
                for v in range(1,k*k):
                    assert (piece[j][v] >> 20)==v<<(4*j)
                    assert piece[j][v]^swaps[v][0]==piece[z][v]
                    checks += 1
        result[str(k)+"_slide_checks"]=checks
    # Exhibit two reachable distinct boards with identical low tag.
    rand = random.Random(77898234)
    w = [0,3,4,5,6,7,8,9,1]
    piece = solvers["B"]["grids"][3][3]
    tags = {}
    for _ in range(30000):
        b = goal(3)
        rand.shuffle(b)
        if not reachable(3,b):
            continue
        code = 0
        for i,x in enumerate(b):
            code ^= piece[i][x]
        low = code & ((1<<20)-1)
        if low in tags and tags[low][0]!=code:
            rows = [tags[low],(code,b)]
            costs = [exact(3,row,w) for _,row in rows]
            if costs[0]==costs[1]:
                continue
            for _,ns in solvers.items():
                assert [ns["solve"](3,row,w) for _,row in rows]==costs
            result["same_tag"] = dict(tag=low,encoded_boards=rows,weights=w,optima=costs)
            break
        tags[low] = code,b
    assert "same_tag" in result
    result["min_ram"] = min(min_ram,gate("end"))
    print(result)
    emit("traps.json",result)


if __name__ == "__main__" and sys.argv[1]=="traps":
    check_traps()
