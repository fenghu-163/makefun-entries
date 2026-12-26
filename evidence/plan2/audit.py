"""Read time logs from the blind commit. Count work on its unchanged main.py once.
CPython 3.13, Windows. No solver changes or new timings.
Run with -B -P -s in a repository containing BASE. Writes only to the given directory.
"""
import ast
import csv
import ctypes
import hashlib
import io
import json
import math
import os
from pathlib import Path
import random
import statistics as st
import subprocess
import sys
from collections import Counter, defaultdict

BASE = "05806416ae4f155cf135e30dbb0fc0428c76fa83"
CLEAN = "45df0aaee784ab8542f81ceca970091e01ba1212"
R = "evidence/review/"
B = "evidence/build/"
ARMS = ["1Y", "1X", "2Y", "3Y"]
out = Path(sys.argv[1])
assert __debug__ and sys.version_info[:2] == (3, 13)
if os.name == "nt":
    k32 = ctypes.windll.kernel32
    assert k32.SetProcessAffinityMask(ctypes.c_void_p(-1), ctypes.c_size_t(1 << int(os.getenv("TSP_CPU", "18"))))


def gate():
    if os.name == "nt":
        v = (ctypes.c_uint64 * 8)()
        v[0] = 64
        assert k32.GlobalMemoryStatusEx(ctypes.byref(v))
        if v[2] >> 20 < 1536:
            raise SystemExit(f"Pause before more work, available MiB {v[2] >> 20}")


def blob(name, ref=BASE):
    return subprocess.check_output(["git", "cat-file", "blob", ref + ":" + name])


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def read(name):
    return list(csv.DictReader(io.StringIO(blob(R + name + ".csv").decode())))


def write(name, data):
    with (out / (name + ".csv")).open("x", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(data[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(data)


gate()
out.mkdir(exist_ok=True, parents=True)
src = blob("main.py")
assert all(blob(n) == blob(n, CLEAN) for n in ("main.py", "verify.py", "LICENSE"))
assert all(src == blob(f"evidence/blind/pair{p[0]}/{p[1]}.py") for p in ("1Y", "2X", "3X"))
doc = json.loads(blob(R + "exact.json"))
extended = json.loads(blob(R + "extended.json"))
for a in ARMS:
    assert sha(blob(f"evidence/blind/pair{a[0]}/{a[1]}.py")) == doc["sha256"][a]
    assert b'"passed":1,"score":100,"tests_passed":2,"tests_total":2' in blob(R + a + "-grade.json")
assert len(set(doc["sha256"].values())) == 4
assert sha(blob(B + "oracle.json")) == doc["oracle_sha256"]
assert len(doc["tests"]) == 63 and sum(len(d["n"]) for d in doc["tests"].values()) == 625

# Import only the original data generators, avoiding the runner's scratch setup.
ns = dict(random=random, math=math, json=json, get=blob)
tree = ast.parse(blob(R + "review.py"))
tree.body = [f for f in tree.body if isinstance(f, ast.FunctionDef)
             and f.name in {"extra", "mixed", "pack", "answers"}]
exec(compile(tree, "review.py", "exec"), ns)
catalog = json.loads(blob(B + "oracle.json"))
cases = {name: ds for name, (ds, ys) in catalog.items()}
cases.update(ns["extra"]())
cases["mix0"], mix_values = ns["mixed"]()["mix0"]
mixed_hash = json.loads(blob(B + "hashes.json"))["mix0"]
run = {"__name__": "frozen"}
exec(compile(src, "main.py", "exec"), run)

# Each Prim step adds one new vertex. Count which one and each endpoint's degree
# only to describe the stored tree when its direct child has a cache miss.
def inspect_file(name, ds):
    gate()
    data = ns["pack"](ds)
    if name == "mix0":
        values, hashes = mix_values, mixed_hash
    else:
        rec = doc["tests"][name]
        values, hashes = rec["values"], [rec["input_sha256"], rec["output_sha256"]]
        if name in catalog:
            assert values == catalog[name][1]
    expected = ns["answers"](values)
    assert [sha(data), sha(expected)] == hashes
    c = Counter()
    details = {}
    eligible = False

    def trace(f, event, arg):
        nonlocal eligible
        if event == "call":
            func = f.f_code.co_name
            if func == "tour":
                gate()
                details.clear()
                eligible = False
            elif func == "visit":
                c["visits"] += 1
                c["root_visits"] += eligible
            elif func == "halfway":
                m = len(f.f_locals["d"]) - 1
                h = m // 2
                c["dp"] += 1
                c["dp_terms"] += sum(math.comb(m, i) * i * (m-i) for i in range(1, h+1))
                c["dp_joins"] += math.comb(m, h) * (m-h)
                if m % 2:
                    c["mirror_joins"] += math.comb(m, h) * (m-h) // 2
                return None
            elif func not in ("upper", "separate"):
                return None
            return trace
        if event != "line":
            return trace
        line = f.f_lineno
        if line == 167:
            c["price_rows"] += 1
        elif line == 100:
            c["opt_checks"] += 1
        elif line == 80:
            c["cut_returns"] += int(bool(f.f_locals["cuts"]))
        elif line == 185:
            c["searches"] += 1
            v = f.f_locals
            lhs = sum(r[0][0] + r[1][0] for r in v["near"]) + 4 * sum(v["prices"])
            lhs += 4 * sum(t for _, t in v["cuts"])
            eligible = lhs > 2 * v["best"] - 64
            c["extra_root"] += eligible
            c["root_edges"] += eligible * math.comb(v["n"], 2)
            c["edges"] += math.comb(v["n"], 2)
        elif line == 215:
            c["one_left"] += 1
        elif line == 222:
            c["two_left"] += int(f.f_locals["mask"].bit_count() == 2)
        elif line == 224:
            c["misses"] += 1
            if f.f_back.f_code.co_name == "visit":
                parent = f.f_back.f_locals["mask"]
                child = f.f_locals["mask"]
                removed = parent ^ child
                last, leaves, counted = details[parent]
                work = child.bit_count() - 1
                assert removed.bit_count() == 1 and last & leaves
                if removed == last:
                    c["last_steps"] += work
                if removed & leaves:
                    c["leaf_steps"] += work
                    # A mask whose own work was counted cannot donate leaf
                    # metadata in turn. Exclude the seed to avoid tracking degree.
                    if removed != (parent & -parent) and not counted:
                        c["direct_steps"] += work
                        details[child] = True
            details[0] = [0, 0]
        elif line == 230:
            c["prim_steps"] += 1
            c["root_steps"] += eligible
            v = f.f_locals
            edge = v["pair"][v["k"]]
            details[0][1] |= edge & details[0][0]
            details[0][0] |= edge
        elif line == 234:
            v = f.f_locals
            assert details[0][0] == v["mask"]
            mask = v["mask"]
            details[mask] = (v["bit"], mask ^ details[0][1], mask in details)
        return trace

    try:
        sys.settrace(trace)
        actual = run["solve"](data)
    finally:
        sys.settrace(None)
    assert actual == expected, name
    if name != "mix0":
        assert c["dp"] == extended["1Y"]["natural_halfway_calls"][name]
    assert c["last_steps"] <= c["leaf_steps"] <= c["prim_steps"]
    assert c["direct_steps"] <= c["leaf_steps"]
    return c

fields = ("searches edges price_rows opt_checks cut_returns extra_root root_edges root_visits root_steps "
          "visits one_left two_left misses prim_steps last_steps leaf_steps direct_steps dp dp_terms dp_joins mirror_joins").split()
samples = defaultdict(dict)
suite = {}
files = []
totals = []
peaks = defaultdict(float)
for mode, raw in [("warm", read("warm")), ("cold", read("cold") + read("mix"))]:
    assert len(raw) == (3095 if mode == "warm" else 5535)
    for row in raw:
        a, name, g = row["arm"], row["file"], row["suite"]
        assert suite.setdefault(name, g) == g
        r = int(row["round"])
        if mode == "cold":
            if a == "1Y":
                peaks[name] = max(peaks[name], float(row["wall_us"]) / 1000)
            if r == 0 and g != "stress":
                continue
            h = int(row["heat"])
            r -= int(g != "stress")
        else:
            h, r = divmod(r, 5)
        key = (mode, name, h, r)
        assert a not in samples[key]
        samples[key][a] = float(row["cpu_us"]) / int(row.get("repeat", 1))
assert set(suite) == set(cases)
assert all(set(v) == set(ARMS + ["null"]) for v in samples.values())
byfile = {(r["mode"], r["file"]): r for r in read("per-file") if r["metric"] == "cpu_us"}
cover = {}
for name, ds in cases.items():
    counts = inspect_file(name, ds)
    n = max(map(len, ds))
    cap = {16: 1900, 15: 1000}.get(n, 800)
    row = dict(file=name, suite=suite[name], T=len(ds), max_n=n, cells=sum(len(d)**2 for d in ds))
    for mode in ("warm", "cold"):
        data = [v for (m, f, h, i), v in samples.items() if m == mode and f == name]
        old = byfile[mode, name]
        assert len(data) == int(old["blocks"])
        mean = {a: st.mean(v[a] for v in data) for a in ARMS + ["null"]}
        for a in ARMS:
            assert round(mean[a] - mean["null"], 3) == float(old[a])
        row[mode + "_cpu_ms"] = round(mean["1Y"] / 1000, 6)
        row[mode + "_null_ms"] = round(mean["null"] / 1000, 6)
        row[mode + "_net_ms"] = round((mean["1Y"] - mean["null"]) / 1000, 6)
    row.update(max_wall_ms=round(peaks[name], 4), cap_ms=cap,
               headroom_ms=round(cap - peaks[name], 4), **{f: counts[f] for f in fields})
    files.append(row)
    cover[name] = counts
write("files", files)

base = [f for f, g in suite.items() if g in ("s", "h", "extra", "mix0")]
proxy = [f for f, g in suite.items() if g in ("s", "h", "t")]
stress = [f for f, g in suite.items() if g == "stress"]
sets = {"original51": base, "sht": proxy, "stress": stress, "minus_plane": [f for f in base if f != "plane"],
        "no_dp_files": [f for f in base if not cover[f]["dp"]], "tail": [f for f in base if cover[f]["dp"]],
        "hard": [f for f in base if f.startswith("hard")], "public": ["ex1-brief", "p1-practice"]}
for s in ("s", "h", "t"):
    sets[s] = [f for f in proxy if suite[f] == s]
check = {(r["mode"], r["set"], r["arm"]): r for r in read("summary") if r["metric"] == "cpu_us"}
comparisons = []
for label, names in sets.items():
    counts = sum((cover[f] for f in names), Counter())
    record = dict(group=label, files=len(names), graphs=sum(len(cases[f]) for f in names))
    for mode in ("warm", "cold"):
        heats = 1 if label == "stress" else (3 if mode == "cold" else 2)
        rounds = 3 if label == "stress" else 5
        scores, wins, beats = defaultdict(list), Counter(), Counter()
        budget = []
        for h in range(heats):
            raw = {a: [sum(samples[mode, f, h, i][a] for f in names) for i in range(rounds)]
                   for a in ARMS + ["null"]}
            ctrl = st.median(raw["null"])
            cost = {a: (round(st.mean(sorted(x - ctrl for x in raw[a])[1:-1]))
                        if mode == "cold" else st.mean(raw[a]) - ctrl) for a in ARMS}
            shift = max(0, -min(cost.values())) if mode == "cold" else 0
            budget.append(st.mean(raw["1Y"]) - st.mean(raw["null"]))
            for a in ARMS:
                scores[a].append(cost[a] + shift)
                for b, x in zip(raw["1Y"], raw[a]):
                    wins[a] += b > x
                    beats[a] += b > ctrl and b - x > .03 * (b - ctrl)
        ref = st.mean(scores["1Y"])
        record[mode + "_mean_net_ms"] = round(st.mean(budget) / 1000, 6)
        record[mode + "_score_ms"] = round(ref / 1000, 6)
        for a in ARMS[1:]:
            gain = lambda b, x: round(100 * (b - x) / b, 3) if b > 0 else ""
            pct = gain(ref, st.mean(scores[a]))
            old = check.get((mode, label, a))
            if old:
                assert abs(ref - float(old["base"])) < 0.002
                assert pct == float(old["gain"]) and wins[a] == int(old["wins"])
            comparisons.append(dict(group=label, mode=mode, arm=a, gain_pct=pct,
                                    block_gain_pct="|".join(str(gain(b, x) if b > 0 else "NA")
                                                            for b, x in zip(scores["1Y"], scores[a])),
                                    wins=wins[a], above_3=beats[a], pairs=rounds * heats))
    record.update({f: counts[f] for f in fields})
    totals.append(record)
write("groups", totals)
write("pairs", comparisons)
print("64 files including mix0, 625 + 32 checked values, 4 source identities verified.")
print("All 512 per-file CPU means and matching published set gains and wins agree.")
print("Source", sha(src), "bytes", len(src), "lines", len(src.splitlines()))


# Scenario scales only. Matrices, setup edges, tree extensions and calls overlap
# in cost. Coefficients are associations across whole files, not microtimings.
def scale(rows, cols):
    # Small least-squares system through the origin. Coefficients in ns.
    a = [[sum(r[i] * r[j] for r in rows) for j in cols + ["warm_net_ms"]] for i in cols]
    for i in range(len(a)):
        p = max(range(i, len(a)), key=lambda j: abs(a[j][i]))
        a[i], a[p] = a[p], a[i]
        a[i] = [x / a[i][i] for x in a[i]]
        for j in range(len(a)):
            if j != i:
                a[j] = [x - a[j][i]*y for x, y in zip(a[j], a[i])]
    coef = dict(zip(cols, [r[-1] * 1e6 for r in a]))
    err = sum(abs(1e6*r["warm_net_ms"] - sum(r[c]*coef[c] for c in cols)) for r in rows)
    return coef, err / 1e6 / len(rows)


fits = []
for cols in [["cells", "edges", "visits", "prim_steps"], ["cells", "visits", "prim_steps"]]:
    for omit in ["none", "s", "h", "t", "extra", "split14"]:
        rows = [r for r in files if not r["dp"] and omit not in (r["suite"], r["file"])]
        coef, err = scale(rows, cols)
        fits.append(dict(predictors=len(cols), omit=omit, files=len(rows),
                         mae_ms=round(err, 6), cells_ns=round(coef["cells"], 3),
                         edges_ns=round(coef["edges"], 3) if "edges" in coef else "",
                         visits_ns=round(coef["visits"], 3), prim_steps_ns=round(coef["prim_steps"], 3)))
write("sensitivity", fits)
