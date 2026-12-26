"""Read two pinned Git trees, never import or run a contender. Stdout is JSON."""
from collections import Counter
from fractions import Fraction as F
from hashlib import sha256
from io import BytesIO
import json
from statistics import mean, median
from subprocess import check_output
import sys

if not __debug__:
    raise RuntimeError("Checks require assertions")
build, blind = sys.argv[1:]
src = "2fd41ef24e4e5f3953c9ac209fa950088f9f4f41"
audit = "fddc499f52fb993e7be10a4ca1c18874a3288f5b"


def blobs(repo, rev, names):
    request = "".join(f"{rev}:{p}\n" for p in names).encode()
    data = BytesIO(check_output(["git", "-C", repo, "cat-file", "--batch"], input=request))
    result = {}
    for p in names:
        oid, typ, size = data.readline().split()
        assert typ == b"blob"
        body = data.read(int(size))
        assert len(body) == int(size) and data.read(1) == b"\n"
        result[p] = (oid.decode(), body)
    assert not data.read()
    return result


def fingerprint(pair):
    oid, body = pair
    return dict(oid=oid, size=len(body), sha256=sha256(body).hexdigest())


logs = blobs(blind, audit, ["evidence/" + f for f in (
    "warm.jsonl", "cold.jsonl", "sources.json", "proof.json", "summary.json")])


def log(f):
    return logs["evidence/" + f][1]


manifest = json.loads(log("sources.json"))
proof = json.loads(log("proof.json"))
old = json.loads(log("summary.json"))
assert manifest["commit"] == src and len(manifest["files"]) == 63
anon = "evidence/blind/"
trial = "evidence/build/"
tags = ["A", "B", "BN", "C", "ABC"]
common = [".gitattributes", "LICENSE", "build.py", "domains.txt"]
tree = blobs(build, src, common + ["main.py", "evidence/mapping.txt"] +
             [anon + p for p in manifest["files"]] +
             [trial + t + ext for t in tags for ext in (".json", ".py")] +
             [trial + p + "grade.json" for p in ("v2", "entry")])
assert all(fingerprint(tree[anon + f]) == v for f, v in manifest["files"].items())
assert tree["main.py"] == tree[anon + "A.py"]
assert tree["domains.txt"] == tree[anon + "domains.txt"]
assert tree[trial + "BN.py"] == tree[anon + "B.py"]
report = dict(build=src, blind=audit, matched_manifest_files=len(manifest["files"]),
              logs={k: fingerprint(v) for k,v in logs.items()},
              common={k: fingerprint(tree[k]) for k in common}, arms={})
mapping = tree["evidence/mapping.txt"][1].decode().splitlines()
for arm, grade in zip("AB", ["v2", "entry"]):
    main = tree[anon + arm + ".py"]
    g = json.loads(tree[trial + grade + "grade.json"][1])
    assert g["bot"]["commit"] == mapping[ord(arm)-65].split()[1]
    assert g["valid"] and not g["bot"]["dirty"] and g["l1"]["reproduced"]
    scores = g["result"]["performance"]["scores"]
    assert scores == dict(passed=1, score=100, tests_passed=3, tests_total=3)
    report["arms"][arm] = dict(main=fingerprint(main), lines=len(main[1].splitlines()),
        five_file_bytes=sum(len(tree[f][1]) for f in common) + len(main[1]),
        grade_commit=g["bot"]["commit"], scores=scores, reproduced=g["l1"]["reproduced"],
        eligibility=g["result"]["eligibility"])

groups = dict(synthetic=[f"synthetic{i:02}" for i in range(1,11)],
              public=["ex1-brief","ex2-edges","p1-practice"],
              stress=["pairs-0","mixed-0","large-0","loose-0"],
              boundary=[f"single{i}" for i in range(8)]+["special","transpose"],
              holdout=["pairs","large","loose"])
parts = list(groups)
groups["fixed"] = sum([groups[k] for k in parts[:3]], [])
groups["all"] = groups["fixed"] + groups["boundary"] + groups["holdout"]
assert set(proof["files"]) == set(groups["all"])
report["coverage"] = {}
for k, names in groups.items():
    ids = []
    for n in names:
        grids = proof["files"][n]["grids"]
        assert proof["files"][n]["ref"] == manifest["files"][f"cases/{n}.out"]["sha256"]
        count = int(tree[anon+"cases/"+n+".in"][1].split(b"\n",1)[0])
        assert count == proof["files"][n]["count"] == len(grids)
        assert count == len(tree[anon+"cases/"+n+".out"][1].splitlines())
        ids.extend(digest for digest, nodes in grids)
    assert [len(ids),len(set(ids))] == [proof["groups"][k][j] for j in ("occurrences","distinct")]
    report["coverage"][k] = [len(names),len(ids),len(set(ids))]

# Static reuse counts on synthetic only. No board states or answers enter this count.
words = iter(tree["domains.txt"][1].split())
table = dict(zip(words,words,strict=True))
assert len(table) == proof["table_keys"] == 2166
assert sum(len(raw)//int(key[1:2]) for key,raw in table.items()) == proof["tuples"] == 144247
reuse = {m: Counter() for m in (2,3)}
for n in groups["synthetic"]:
    rows = iter(tree[anon+"cases/"+n+".in"][1].splitlines())
    seen = set()
    for _ in range(int(next(rows))):
        size, cages = next(rows).split()
        for _ in range(int(cages)):
            op, goal, width, *_cells = next(rows).split()
            m = int(width)
            if m not in reuse:
                continue
            raw = table[size+width+op+goal]
            c = reuse[m]
            c["cages"] += 1
            c["raw_tuples"] += len(raw)//m
            if (m,raw) in seen:
                c["repeated_cages"] += 1
                c["repeated_tuples"] += len(raw)//m
            seen.add((m,raw))
    assert next(rows,None) is None
report["synthetic_raw_reuse_within_file"] = reuse


def pct(n):
    return round(float(100*n), 6)


def summarize(pairs):
    assert all(a>0 and b>0 for a,b in pairs)
    ratios = [(a-b)/a for a,b in pairs]
    return dict(blocks=len(pairs), positive=sum(x>0 for x in ratios),
        strictly_over_3=sum(x>F(3,100) for x in ratios),
        paired_median_pct=pct(median(ratios)),
        pooled_pct=pct(sum(a-b for a,b in pairs)/sum(a for a,b in pairs)),
        by_block_pct=[pct(x) for x in ratios])


report["build_screen_vs_v2"] = {}
for t in tags:
    commit, digest, _, _, reps, pairs, _ = json.loads(tree[trial+t+".json"][1])
    assert digest == fingerprint(tree[trial+t+".py"])["sha256"] and reps == 18 and len(pairs)==9
    times = [(round(p["0"][0]*reps*1e6), round(p["1"][0]*reps*1e6)) for p in pairs]
    report["build_screen_vs_v2"][t] = dict(commit=commit,
        median_delta_ms=round(median(a-b for a,b in times)/reps/1e6,6),
        **summarize([(F(a),F(b)) for a,b in times]))

hot, cold = {}, {}
checks = Counter()
for h, k, a, reps, _, cpu, _, _, files in map(json.loads,log("warm.jsonl").splitlines()):
    assert set(files) == set(groups[k]) and reps == (1 if h<0 else 20)
    assert (h,k,a) not in hot
    hot[h,k,a] = F(cpu,reps)
for h,r,a,n,_,_,u,s,_,_,_,digest in map(json.loads,log("cold.jsonl").splitlines()):
    assert (h,r,a,n) not in cold
    cold[h,r,a,n] = u+s
    if a != "N":
        assert digest == manifest["files"][f"cases/{n}.out"]["sha256"]
        checks[a] += 1
assert len(cold)==5040 and len(hot)==195 and checks==dict(A=1680,B=1680)
report["cold_digest_matches_including_warmup"] = checks
report["blind_B_vs_A"] = {}
for k in ("synthetic","all"):
    series = {"warm":[], "cold5":[], "cold6":[]}
    for h in range(12):
        w = {a:sum(hot[h,p,a] for p in (parts if k=="all" else [k])) for a in "ABN"}
        series["warm"].append([w[a]-w["N"] for a in "AB"])
        if k=="all" and h%2:
            continue
        for rounds in (5,6):
            v = {a:[sum(cold[h,r,a,n] for n in groups[k]) for r in range(1,rounds+1)] for a in "ABN"}
            control = median(list(map(F,v["N"])))
            series[f"cold{rounds}"].append([mean(sorted(map(F,v[a]))[1:-1])-control for a in "AB"])
    for mode, rows in series.items():
        archived = old["groups"][k]["cpu_ms"][mode]["pairs"]
        assert len(rows) == len(archived)
        assert all(abs(float(x/10**6)-y)<1e-8 for pair,ref in zip(rows,archived)
                   for x,y in zip(pair,ref))
        a,b = (mean(column)/10**6 for column in zip(*rows))
        report["blind_B_vs_A"][k+"_"+mode] = dict(
            A_mean_ms=round(float(a),6), B_mean_ms=round(float(b),6),
            B_3pct_ms=round(float(b*F(3,100)),6), **summarize(rows))
sys.stdout.buffer.write((json.dumps(report,indent=2)+"\n").encode("ascii"))
