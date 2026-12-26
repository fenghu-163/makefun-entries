"""Summarize Windows audit runs. Run in the review workspace."""
import csv
import math
import json
from pathlib import Path
from statistics import mean, median
from collections import defaultdict
import sys

E = Path(__file__).resolve().parent/"evidence"
expected = json.loads((E/"expected.json").read_bytes())


def read(name):
    with (E/(name+".csv")).open() as f:
        return list(csv.DictReader(f))


def delta(a,b):
    return (b/a-1)*100


def report(label, pairs):
    a,b = map(mean,zip(*pairs))
    w = sum(x>y for x,y in pairs)
    t = sum(x==y for x,y in pairs)
    l = len(pairs)-w-t
    p = sum(math.comb(w+l,i) for i in range(w,w+l+1))/2**(w+l)
    print(f"{label:24} {a:.3f} {b:.3f} {delta(a,b):+.3f}%  [B lower/tie/higher {w}/{t}/{l}; sign p {p:.5f}]")


def group(ix):
    pack, name = ix.split("_",1)
    if pack=="public": return pack
    if name=="edge": return "edge"
    return pack+("3" if name in ("many3","shuffle3","r3-0-0") else "4")


def subsets(ix):
    g = group(ix)
    return [g,"all"] + ([g[:-1]] if g[-1] in "34" else []) + (["blind"] if g.startswith(("original","held")) else [])


def warm():
    rows = read("warm")
    print("warm records",len(rows),"min RAM",min(int(x["available_mib"]) for x in rows))
    assert len(rows)==160
    sums = defaultdict(float)
    for r in rows:
        g = r["group"]
        for label in [g,"all"]+([g[:-1]] if g[-1] in "34" else [])+(["blind"] if g.startswith(("original","held")) else []):
            for field in ("cpu_ms","wall_ms","cycles"):
                sums[label,field,int(r["round"]),r["who"]] += float(r[field])/int(r["reps"])
    for g in dict.fromkeys(z[0] for z in sums):
        report("warm "+g,[(sums[g,"cpu_ms",r,"A"],sums[g,"cpu_ms",r,"B"]) for r in range(10)])
        cyc = [mean(sums[g,"cycles",r,k] for r in range(10))/1e6 for k in "AB"]
        med = [median(sums[g,"cpu_ms",r,k] for r in range(10)) for k in "AB"]
        print(f"  median CPU {med[0]:.3f} / {med[1]:.3f} ({delta(*med):+.2f}%), mean cycles delta {delta(*cyc):+.2f}%")


def cold():
    qual,heat = read("qual"), read("heat")
    assert len(qual)==96 and len(heat)==1728
    for src in [qual,heat]:
        print("cold",len(src),"min RAM",min(int(x["available_mib"]) for x in src))
        for who in "AB":
            sub = [r for r in src if r["who"]==who]
            for field in ("cpu_ms","wall_ms","peak_ws_bytes"):
                peak = max(sub,key=lambda r:float(r[field]))
                print("max",who,field,peak["file"],peak[field], "mean",round(mean(float(r[field]) for r in sub),3))
    for field in ("wall_ms","cpu_ms","cycles"):
        report("qual "+field,[[sum(float(x[field]) for x in qual if x["who"]==k and int(x["round"])==r) for k in "AB"] for r in range(2)])
    heat = [x for x in heat if int(x["round"])>0]
    for label in dict.fromkeys(g for ix in expected for g in subsets(ix)):
        bucket = [x for x in heat if label in subsets(x["file"])]
        data = defaultdict(float)
        for x in bucket:
            for field in ("cpu_ms","wall_ms","cycles"):
                data[int(x["block"]),int(x["round"]),x["who"],field] += float(x[field])
        all_pairs, trim_pairs, raw_trim, nulls = [], [], [], []
        for b in range(4):
            vals = [[data[b,r,k,"cpu_ms"] for r in range(1,6)] for k in "ABN"]
            a,c,n = vals
            null = median(n)
            nulls.append(null)
            raw_trim.append([mean(sorted(x)[1:-1]) for x in (a,c)])
            trim_pairs.append([x-null for x in raw_trim[-1]])
            all_pairs.extend(zip(a,c))
        report(label+" raw",all_pairs)
        report(label+" trimmed",raw_trim)
        report(label+" trimmed net",trim_pairs)
        print("  control",nulls,"net by heat",[[round(v,3) for v in pair] for pair in trim_pairs])
        for field in ("cycles","wall_ms"):
            x,y = [mean(data[b,r,k,field] for b in range(4) for r in range(1,6)) for k in "AB"]
            print(f"  {field} {x:.2f}/{y:.2f} ({delta(x,y):+.2f}%)")
    for ix in expected:
        rows = [x for x in heat if x["file"]==ix]
        pairs = [[mean(float(x[f]) for x in rows if x["who"]==k) for k in "AB"]
                 for f in ["cpu_ms","wall_ms","cycles","peak_ws_bytes"]]
        print(ix,"CPU/wall/cycles/peak_ws %",*(round(delta(*pair),2) for pair in pairs))


if __name__=="__main__":
    cold()
    if "cold" not in sys.argv:
        warm()


def confirm():
    rows = read("confirm")
    assert len(rows)==1080
    print("Confirm min MiB",min(int(x["available_mib"]) for x in rows))
    for k in "AB":
        print("max",k,[(field,max(float(r[field]) for r in rows if r["who"]==k))
                       for field in ("cpu_ms","wall_ms","peak_ws_bytes")])
    for g in ("all","held","held3","held4","ex1-brief"):
        by = defaultdict(float)
        for x in rows:
            ix = x["file"]
            if g not in subsets(ix) and not ix.endswith(g):
                continue
            for field in ("cpu_ms","wall_ms","cycles"):
                by[int(x["block"]),int(x["round"]),x["who"],field] += float(x[field])
        for field in ("cpu_ms","wall_ms","cycles"):
            raw, trim, net, null = [],[],[],[]
            for b in range(6):
                a,c,n = [[by[b,r,k,field] for r in range(1,6)] for k in "ABN"]
                raw.extend(zip(a,c))
                trim.append([mean(sorted(t)[1:-1]) for t in (a,c)])
                null.append(median(n))
                net.append([v-null[-1] for v in trim[-1]])
            report(g+" raw "+field,raw)
            if field == "cpu_ms":
                report(g+" trim",trim)
                if g in ("all","held","held4"):
                    report(g+" trim net",net)
                    print(" control",null,"pairs",[[round(v,2) for v in p] for p in net])


if __name__=="__main__" and (E/"confirm.csv").exists():
    confirm()
