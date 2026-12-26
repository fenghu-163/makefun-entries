"""Windows host analysis of unmodified B. No variants, no patching, no submission."""
import csv
import ctypes as ct
import gc
import hashlib
import itertools
import json
import random
import runpy
import statistics
import subprocess
import sys
import time
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "evidence"
KIT = HERE.parent / "weightedtile-astra-20261226" / "kit"
BUILD = HERE.parent / "weightedtile-build-20261227" / "repo"
REVIEW = HERE.parent / "weightedtile-blind-20261227" / "repo"
RUN = REVIEW.parent / "run"
HOST = ct.WinDLL("kernel32")
PROC = ct.c_void_p(-1)
CORE = 1 << 14
assert HOST.SetProcessAffinityMask(PROC, ct.c_size_t(CORE))
samples = []


def gate():
    info = (ct.c_ulonglong * 8)(64)
    assert HOST.GlobalMemoryStatusEx(ct.byref(info))
    mib = info[2] >> 20
    samples.append(mib)
    if mib < 1536:
        raise SystemExit(f"STOP at {mib} MiB")
    return mib


def ticks():
    n = ct.c_ulonglong()
    assert HOST.QueryProcessCycleTime(PROC, ct.byref(n))
    return n.value


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def get(repo, rev, name):
    gate()
    data = subprocess.check_output(["git", "-C", repo, "show", rev + ":" + name])
    assert data == (repo / name).read_bytes(), name
    digest[str(repo.parent.name) + "/" + name] = sha(data)
    return data


def emit(name, obj):
    (OUT / name).write_bytes((json.dumps(obj, indent=2, ensure_ascii=False) + "\n").encode())


def write_csv(name, rows):
    with (OUT / name).open("w", newline="", encoding="ascii") as f:
        writer = csv.DictWriter(f, list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def parse(raw):
    it = iter(raw.splitlines())
    rows = []
    for _ in range(int(next(it))):
        k = int(next(it))
        tiles = [int(n) for _ in range(k) for n in next(it).split()]
        w = [0] + list(map(int, next(it).split()))
        assert sorted(tiles) == list(range(k*k)) and len(w) == k*k
        rows.append((k, tiles, w))
    assert next(it, None) is None
    return rows


def load():
    assert sys.version_info[:2] == (3, 13)
    ref = "cc5492ac51fe69b6ef7da91e6ba5af22919f2985"
    build = "42b8214875cdc216fa8b87c55a76cf211d94de9f"
    source = get(BUILD, build, "main.py")
    assert source == get(BUILD, "1ef7615a", "main.py") == get(BUILD, build, "evidence/blind/B.py")
    assert sha(source) == "987233beb03a3d57a09c825601f496fcf7d1025a7f9626bcc9171ec24de379f6"
    for name in ["tagslots.json", "defer.json", "originaldiag.json"]:
        get(BUILD, build, "evidence/" + name)
    for name in ["warm.csv", "heat.csv", "qual.csv", "confirm.csv", "traps.json", "expected.json", "oracle.json"]:
        get(REVIEW, ref, "evidence/" + name)
    ans = json.loads((REVIEW / "evidence/expected.json").read_bytes())
    hashes = json.loads((REVIEW / "evidence/oracle.json").read_bytes())["hashes"]
    assert set(ans) == set(hashes) and len(ans) == 24 and sum(map(len, ans.values())) == 628
    files = {}
    for name, answers in ans.items():
        raw = (RUN / name / (name.split("_", 1)[1] + ".in")).read_bytes()
        assert sha(raw) == hashes[name]
        files[name] = list(zip(parse(raw), answers, strict=True))
    return runpy.run_path(str(BUILD / "main.py"))["solve"], files


def verify():
    online = (HERE / "current-kit.json").read_bytes()
    assert online == (KIT / "kit.json").read_bytes()
    info = json.loads(online)
    assert info["phase"] == "dev" and len(info["files"]) == 15
    for spec in info["files"]:
        gate()
        path = KIT / spec["path"]
        assert path.stat().st_size == spec["size"]
        with path.open("rb") as f:
            assert hashlib.file_digest(f, "sha256").hexdigest() == spec["sha256"]
    manifest = json.loads((KIT / "examples/reference/manifest.json").read_bytes())
    assert manifest["compare"]["mode"] == "lines"
    assert [x["time_cap_ms"] for x in manifest["cases"]] == [1500, 1500]
    lines = (KIT / "competition.yaml").read_bytes().splitlines(keepends=True)
    selected = [22, 32, 33, 34, 35, 36, 37, 43, 44, 45, 46, 47, 53, 55, 57, 75, 85, 88, 91,
                *range(119, 133), *range(197, 205), *range(227, 232)]
    (OUT / "kit-lines.txt").write_bytes(b"".join(lines[i-1] for i in selected))
    emit("verified.json", dict(kit_url="https://make.fun/api/competitions/" + info["competition"] +
                              "/kit?format=json", raw_manifest_sha256=sha(online), bundle=info["bundle_sha256"],
                              files_verified=info["files"], source_lines=selected, dev=manifest, inputs_checked=24,
                              upstream_sha256=digest))


def hot(solve, files):
    gc.disable()
    rows = []
    rng = random.Random(427102)
    order = list(files)
    for name, batch in files.items():
        gate()
        for args, expect in batch:
            assert solve(*args) == expect
    for r in range(5):
        rng.shuffle(order)
        for name in order:
            batch = files[name]
            # Roughly 100 ms of work per cell. Short public example only for correctness.
            reps = (100 if "ex1-" in name else 2 if "heavy" in name or "r4-" in name else
                    4 if "deep" in name or "r3-" in name else 10)
            mb = gate()
            wall, cpu, clocks = time.perf_counter_ns(), time.process_time_ns(), ticks()
            for _ in range(reps):
                for args, expect in batch:
                    assert solve(*args) == expect
            elapsed = ticks() - clocks
            used, span = time.process_time_ns() - cpu, time.perf_counter_ns() - wall
            rows.append(dict(round=r, file=name, reps=reps, cpu_ms=used/1e6, wall_ms=span/1e6,
                             cycles=elapsed, available_mib=mb))
            gate()
        print("round", r, min(samples), flush=True)
    write_csv("hot-B.csv", rows)


def classify(k, weights, visits, final_d):
    """Offline census only. Exhaust every subset of <=4 tiles already in their goal line."""
    parts = []
    size = k*k
    for stride, step in [(k, 1), (1, k)]:
        for i in range(k):
            ids = [i*stride + j*step for j in range(k)]
            tiles = [x+1 for x in ids if x+1 < size]
            pos = [4*x for x in ids]
            bits = sum(15 << x for x in pos)
            parts.append((bits, pos, set(tiles), {}))
    bins = Counter()
    contexts = set()
    only_home = set()
    seen_lines = set()
    for code, d, options in visits:
        board = code >> 20
        value = 0
        for bits, pos, home, cache in parts:
            key = board & bits
            if key not in cache:
                seq = [(key >> r) & 15 for r in pos]
                seq = [v for v in seq if v in home]
                if seq == sorted(seq):
                    cache[key] = 0
                else:
                    keep = max(sum(weights[t] for t in sub) for r in range(len(seq)+1)
                               for sub in itertools.combinations(seq, r) if list(sub) == sorted(sub))
                    cache[key] = sum(weights[t] for t in seq) - keep
            value += cache[key]
        bins["lc_above" if d+value > final_d else "lc_tie" if d+value == final_d else "lc_below"] += 1
        # Describe the contexts of B's own observed edges on the retained side only.
        # No heuristic move evaluation or new frontier. The goal ends B's final visit early.
        if k == 4 and d+value <= final_d:
            z = next(i for i in range(16) if not (board >> (4*i) & 15))
            for shift, moves, _ in options:
                j = (shift-20)//4
                t = (code >> shift) & 15
                bins["kept_edges"] += 1
                r, c = divmod(t-1,4)
                line = r if abs(z-j)==4 else 4+c
                bits, pos, _, _ = parts[line]
                if 4*z in pos or 4*j in pos:
                    s = 4*z if 4*z in pos else 4*j
                    bins["cross"] += 1
                    contexts.add((line, s, t, board & (bits ^ (15 << s))))
                    home = parts[line][2]
                    others = tuple(v if v in home and v != t else 0 for v in
                                   ((board >> q) & 15 for q in pos))
                    only_home.add((line, s, t, others))
                    seen_lines.add((line, others))
                    seen_lines.add((line, tuple(t if q == s else v for q,v in zip(pos,others))))
                if d == final_d and (board ^ (moves[t][0] >> 20)) == 0x0fedcba987654321:
                    break
    bins["distinct"] = len(contexts)
    bins["home_only"] = len(only_home)
    bins["line_shapes"] = len(seen_lines)
    return bins


def census(solve, files):
    # The line events only observe B. No candidate edits, no timings with callbacks enabled.
    mon = sys.monitoring
    tool = mon.PROFILER_ID
    mon.use_tool_id(tool, "count_B")
    outcomes = []
    inventory = []

    def count(code, line):
        if line == 79:
            local = sys._getframe(1).f_locals
            visits.append((local["board"], local["penalty"], local["options"]))
        elif line == 74:
            local = sys._getframe(1).f_locals
            nums["levels"] += 1
            nums["seeds_last"] = len(local["active"])
            nums["pops_last"] = 0
        elif line == 76:
            nums["pop"] += 1
            nums["pops_last"] += 1
        elif line == 85:
            local = sys._getframe(1).f_locals
            nums["last_left"] = len(local["active"])
            nums["high"] = sum(map(len, local["waiting"].values()))
            if nums["high"] + nums["last_left"] >= 5000:
                gate()
                queue = [local["active"], *local["waiting"].values()]
                states = [item for q in queue for item in q]
                n = len(states)
                assert n == len({id(item) for item in states}) == len({id(b) for b, _ in states})
                pair = sum(map(sys.getsizeof, states))
                payload = sum(sys.getsizeof(b) for b, _ in states)
                slots = sum(map(sys.getsizeof, queue))
                closed_mem = sys.getsizeof(local["closed"]) + sum(map(sys.getsizeof, local["closed"]))
                inventory.append(dict(file=name, index0=ix, k=k, pending=n, item_pairs_B=pair,
                                      boards_B=payload, queue_lists_B=slots, closed_with_keys_B=closed_mem))
        elif line == 86:
            nums["zero"] += 1
        elif line == 90:
            nums["miss"] += 1
        elif line == 93:
            nums["heap"] += 1
        elif line == 96:
            nums["positive"] += 1
        else:
            return mon.DISABLE

    mon.register_callback(tool, mon.events.LINE, count)
    mon.set_local_events(tool, solve.__code__, mon.events.LINE)
    old = json.loads((BUILD / "evidence/tagslots.json").read_bytes())[0]
    previous = {(n, i): c for n, i, _, c in old}
    for name, batch in files.items():
        for ix, ((k, board, weights), answer) in enumerate(batch):
            gate()
            visits = []
            nums = Counter()
            assert solve(k, board, weights) == answer
            nums["expanded"] = len(visits)
            nums["dup"] = nums["pop"] - len(visits)
            assert nums["dup"] >= 0
            if visits:
                gate()
                d = visits[-1][1]
                h = sum(weights[t]*(abs(i//k-(t-1)//k) + abs(i%k-(t-1)%k))
                        for i, t in enumerate(board) if t)
                assert answer == h + 2*d
                nums["last"] = sum(p == d for _, p, _ in visits)
                nums["edges"] = nums["zero"] + nums["positive"] + 1  # goal generated
                assert nums["high"] + nums["last_left"] + nums["pop"] == nums["edges"]
                nums.update(classify(k, weights, visits, d))
                assert nums["lc_above"] + nums["lc_tie"] + nums["lc_below"] == len(visits)
            else:
                assert answer in (-1, 0)
            group, label = name.split("_", 1)
            if group in ("original", "public"):
                check = previous[label, ix]
                for field in ["pop", "high", "zero", "miss", "heap", "dup", "last", "N", "pos"]:
                    assert nums[{"N":"expanded", "pos":"positive"}.get(field, field)] == check.get(field, 0)
            fields = ("pop expanded dup edges zero positive levels miss heap high last_left seeds_last "
                      "pops_last last lc_above lc_tie lc_below kept_edges cross distinct home_only line_shapes").split()
            outcomes.append(dict(file=name, index0=ix, k=k, answer=answer,
                                 **{key:nums[key] for key in fields}))
        print(name, len(batch), "min MiB", min(samples), flush=True)
    mon.set_local_events(tool, solve.__code__, 0)
    mon.register_callback(tool, mon.events.LINE, None)
    mon.free_tool_id(tool)
    write_csv("states.csv", outcomes)
    write_csv("inventory.csv", sorted(inventory, key=lambda r:-r["pending"]))


def summary(files):
    mean, median = statistics.mean, statistics.median
    def read(path):
        with path.open(newline="") as f:
            return list(csv.DictReader(f))
    upstream = REVIEW / "evidence"
    warm, qual, heat, confirm = [read(upstream / (s + ".csv")) for s in ("warm","qual","heat","confirm")]
    assert list(map(len, (warm, qual, heat, confirm))) == [160, 96, 1728, 1080]
    hot = read(OUT / "hot-B.csv")
    state = read(OUT / "states.csv")
    assert len(state) == 628 and len(hot) == 120
    def group(f):
        label, stem = f.split("_", 1)
        if label == "public":
            return label
        if stem == "edge":
            return "edge"
        return label + str(files[f][0][0][0])
    def trimmed(rows, n, who="B"):
        counter = Counter()
        for r in rows:
            if int(r["round"]):
                counter[int(r["block"]), int(r["round"]), r["who"]] += float(r["cpu_ms"])
        out = []
        for block in range(n):
            a, b = [[counter[block, rd, w] for rd in range(1, 6)] for w in (who, "N")]
            out.append(round(mean(sorted(a)[1:-1]) - median(b), 6))
        return out
    def line(label, names):
        hh = [r for r in heat if r["file"] in names]
        bb = [r for r in hh if r["who"] == "B" and int(r["round"])]
        nn = [r for r in hh if r["who"] == "N" and int(r["round"])]
        assert len(bb) == len(nn) == 20*len(names)
        combined = [r for r in qual + hh + confirm if r["who"] == "B" and r["file"] in names]
        ss = [r for r in state if r["file"] in names]
        def sum_means(key):
            return sum(mean(float(r[key])/int(r["reps"]) for r in hot if r["file"] == name) for name in names)
        def raw(rows, key):
            return sum(float(x[key]) for x in rows)/20
        cold = trimmed(hh, 4)
        def total(i):
            return sum(int(r[i]) for r in ss)
        top = max(ss, key=lambda r: int(r["expanded"]))
        fields = list(ss[0])[4:]
        row = dict(name=label, files=len(names), cases=len(ss), hot_cpu=sum_means("cpu_ms"),
                   hot_wall=sum_means("wall_ms"), hot_Mcycles=sum_means("cycles")/1e6,
                   cold_cpu=raw(bb,"cpu_ms"), empty_cpu=raw(nn,"cpu_ms"),
                   cold_diff=raw(bb,"cpu_ms")-raw(nn,"cpu_ms"), trimmed_net=mean(cold),
                   diff_Mcycles=(raw(bb,"cycles")-raw(nn,"cycles"))/1e6,
                   median_wall_sum=sum(median(float(r["wall_ms"]) for r in bb if r["file"] == f) for f in names),
                   max_wall=max(float(r["wall_ms"]) for r in combined),
                   max_cpu=max(float(r["cpu_ms"]) for r in combined),
                   max_KiB=max(int(r["peak_ws_bytes"]) for r in combined)//1024,
                   max_index0=top["file"] + "#" + top["index0"], max_expanded=int(top["expanded"]),
                   **{i:total(i) for i in fields})
        return {k: round(v, 5) if isinstance(v,float) else v for k,v in row.items()}
    by_file = [line(name, [name]) for name in files]
    write_csv("profile.csv", sorted(by_file, key=lambda r:-r["hot_cpu"]))
    sets = {"all": list(files)}
    for f in files:
        sets.setdefault(group(f), []).append(f)
    sets["heavy6"] = [f for f in files if "_heavy" in f]
    sets["stress10"] = [f for f in files if "_heavy" in f or "_r4-" in f]
    sets["pure4"] = [f for f in files if group(f).endswith("4")]
    sets["pure3"] = [f for f in files if group(f).endswith("3")]
    sets["base7"] = [f for f in files if f.startswith(("public_", "original_")) and "_heavy" not in f]
    sets["short14"] = [f for f in files if f not in sets["stress10"]]
    for prefix in ("original_", "held_"):
        sets[prefix+"10"] = [f for f in files if f.startswith(("public_",prefix))]
    write_csv("groups.csv", [line(name, names) for name, names in sets.items()])
    prev = {}
    for row in warm:
        if row["who"] == "B":
            prev.setdefault(row["group"], []).append(float(row["cpu_ms"])/int(row["reps"]))
    defer = json.loads((BUILD / "evidence/defer.json").read_bytes())
    old = [sum(median(r[i]) for r in defer.values()) for i in (0,1)]
    def peak(field):
        return max((r for r in qual+heat+confirm if r["who"]=="B"), key=lambda r:float(r[field]))
    more = {"previous_hot_B": {key:mean(v) for key,v in prev.items()}, "previous_hot_sum_B":sum(map(mean,prev.values())),
            "trimmed_all_B":trimmed(heat,4), "trimmed_all_A":trimmed(heat,4,"A"),
            "trimmed_confirm_B":trimmed(confirm,6), "trimmed_confirm_A":trimmed(confirm,6,"A"),
            "peak_wall":peak("wall_ms"), "peak_ws":peak("peak_ws_bytes"),
            "A_then_deferred_A":old, "deferred_A_saving_pct":100*(1-old[1]/old[0])}
    emit("crosscheck.json",more)
    print(more)


def primitives():
    """Independent object costs only. No game data, puzzle moves, solver or search."""
    import timeit
    rng = random.Random(6471)
    gc.disable()
    # Separate group baselines. Tuples are released in bulk when the buffer is cleared.
    # Every expression sees the same 16K opaque large integers, no input/output files.
    objects = [rng.randrange(1 << 83, 1 << 90) for _ in range(16384)]
    tests = {
        "ref": "y = x", "and": "y = x & m", "xor": "y = x ^ m",
        "shift_load": "y = a[x >> 84]", "pair": "b.append((x, link))",
        "triple": "b.append((x, link, link))", "pointer": "b.append(x)",
        "new_pair": "b.append((x ^ m, link))", "new_pointer": "b.append(x ^ m)",
    }
    timers = {k: timeit.Timer("for x in objects:\n    " + stmt + "\nb.clear()",
                             setup="b=[]\na=[[] for _ in range(64)]\nlink=a[0]\nm=(1<<84)-1",
                             globals={"objects":objects}) for k, stmt in tests.items()}
    data = []
    order = list(timers)
    for i in range(10):
        rng.shuffle(order)
        for t in order:
            mb = gate()
            duration = timers[t].timeit(number=32)
            data.append(dict(round=i, op=t, ns=duration*1e9/(len(objects)*32), available_mib=mb))
    write_csv("primitive.csv", data)
    print({k:statistics.median(r["ns"] for r in data if r["round"] and r["op"]==k) for k in tests})


def containers():
    """Time basic traversal of fixed Python lists, with no search or list growth."""
    import timeit
    rng = random.Random(8623)
    gc.disable()
    tests = {"pop":"while seq:\n    x, y = seq.pop()", "iterate":"for x, y in seq:\n    pass"}
    rows = []
    for size in (16, 128, 2048):
        objects = [(rng.randrange(1 << 83, 1 << 90), []) for _ in range(size)]
        timers = {k:timeit.Timer("seq = src.copy()\n" + stmt + "\nseq.clear()", setup="src=objects",
                                globals={"objects":objects}) for k,stmt in tests.items()}
        for i in range(10):
            for op in (["pop","iterate"] if i%2 else ["iterate","pop"]):
                mb = gate()
                duration = timers[op].timeit(number=524288//size)
                rows.append(dict(size=size, round=i, op=op, ns=duration*1e9/524288, available_mib=mb))
        print(size, {op:statistics.median(r["ns"] for r in rows if r["size"]==size and r["op"]==op)
                     for op in tests})
    write_csv("traversal.csv", rows)


if __name__ == "__main__":
    mode, = sys.argv[1:]
    digest = {}
    print("RAM MiB", gate(), "core", CORE, "mode", mode, flush=True)
    if mode not in ("primitives", "containers"):
        fn, cases = load()
    if mode == "verify":
        verify()
    elif mode == "hot":
        hot(fn, cases)
    elif mode == "census":
        census(fn, cases)
    elif mode == "summary":
        summary(cases)
    elif mode == "primitives":
        primitives()
    elif mode == "containers":
        containers()
    else:
        raise ValueError(mode)
    emit(mode + "-run.json", dict(mode=mode, python=sys.version, mask=CORE, start=samples[0],
                                 end=gate(), minimum=min(samples), samples=len(samples)))
