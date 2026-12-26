"""Rebuild summary tables, including the complete signed gain distribution."""
import csv
import json
import statistics as st
import math
from collections import defaultdict
from pathlib import Path
import os

D = Path(os.environ.get("TSP_OUT",Path(__file__).resolve().parent))
arms = ["1Y","1X","2Y","3Y"]
combos = {"s":"s","h":"h","t":"t","extra":"e","stress":"w","mix0":"m",
          "sh":"sh","sht":"sht","original":"she","original51":"shem","nonstress":"shtem"}
groups = {"s":"s","h":"h","t":"t","extra":"e","stress":"w","mix0":"m"}
nfiles = dict(s=10,h=10,t=10,e=30,w=3,m=1)
def read(mode):
    with (D/(mode+".csv")).open() as f:
        return list(csv.DictReader(f))
def write(name,rows):
    with (D/(name+".csv")).open("w",newline="") as f:
        w = csv.DictWriter(f,list(rows[0]),lineterminator="\n")
        w.writeheader()
        w.writerows(rows)

def rate(base,other):
    return round(100*(base-other)/base,3) if base>0 else None

def trimmed(xs):
    return round(st.mean(sorted(xs)[1:-1]))

def heat(table,mode):
    blockrows = []
    byfile = []
    for metric in ["cpu_us","cycles","wall_us"]:
        allrows = defaultdict(dict)
        for row in table:
            group = groups[row["suite"]]
            arm = row["arm"]
            i = int(row["round"])
            if mode=="cold" and group!="w" and i==0:
                continue
            heat = int(row["heat"]) if mode=="cold" else i//5
            rr = i if mode=="cold" else i%5
            uid = (group,row["file"],heat,rr)
            assert arm not in allrows[uid]
            allrows[uid][arm] = float(row[metric])/int(row.get("repeat",1))
        files = defaultdict(lambda:defaultdict(list))
        for (group,name,h,i),v in allrows.items():
            assert sorted(v)==sorted(arms+["null"])
            for a,t in v.items():
                files[name][a].append(t)
        for name,data in files.items():
            null = st.mean(data["null"])
            vals = {a:st.mean(data[a])-null for a in arms}
            byfile.append(dict(mode=mode,metric=metric,file=name,blocks=len(data["null"]),mean_null=round(null,3),
                               **{a:round(t,3) for a,t in vals.items()},
                               **{"gain_"+a:rate(vals["1Y"],vals[a]) for a in arms[1:]}))
        for key,which in combos.items():
            runs = defaultdict(lambda:defaultdict(lambda:defaultdict(list)))
            for (group,name,h,i),v in allrows.items():
                if group in which:
                    for a,t in v.items():
                        runs[h][i][a].append(t)
            for h,rounds in runs.items():
                assert len(rounds)==(3 if key=="stress" else 5)
                for i,vs in rounds.items():
                    assert all(len(ts)==sum(nfiles[g] for g in which) for ts in vs.values())
                raw = {a:[sum(v[a]) for v in rounds.values()] for a in arms+["null"]}
                ctrl = st.median(raw["null"])
                if mode=="cold":
                    net = {a:trimmed([x-ctrl for x in raw[a]]) for a in arms}
                    shift = max(0,-min(net.values()))
                else:
                    net = {a:st.mean(raw[a])-ctrl for a in arms}
                    shift = 0
                baseline = net["1Y"]+shift
                for a in arms:
                    diffs = [x-y for x,y in zip(raw["1Y"],raw[a])]
                    blockrows.append(dict(mode=mode,metric=metric,set=key,heat=h,arm=a,
                                    median_null=round(ctrl,3),shift=shift,signed_net=round(net[a],3),
                                    score=round(net[a]+shift,3),gain_pct=rate(baseline,net[a]+shift),
                                    wins=sum(x>0 for x in diffs),ties=diffs.count(0),losses=sum(x<0 for x in diffs),
                                    mean_diff=round(st.mean(diffs),3),raw="|".join(str(round(x,3)) for x in raw[a]),
                                    control="|".join(str(round(x,3)) for x in raw["null"])))
    return blockrows,byfile

def summarize(blocks):
    result = []
    for metric in ["cpu_us","cycles","wall_us"]:
        for mode in ["cold","warm"]:
            for key in combos:
                rows = [r for r in blocks if r["mode"]==mode and r["set"]==key and r["metric"]==metric]
                if not rows:
                    continue
                base = st.mean(r["score"] for r in rows if r["arm"]=="1Y")
                for a in arms:
                    arm = [r for r in rows if r["arm"]==a]
                    net = st.mean(r["score"] for r in arm)
                    wins = sum(r["wins"] for r in arm)
                    losses = sum(r["losses"] for r in arm)
                    count = wins+losses
                    p = sum(math.comb(count,i) for i in range(wins,count+1))/2**count
                    result.append(dict(mode=mode,metric=metric,set=key,arm=a,base=round(base,3),
                                net=round(net,3),gain=rate(base,net),diff=round(base-net,3),
                                heats="|".join(str(r["gain_pct"]) for r in arm),
                                wins=wins,ties=sum(r["ties"] for r in arm),
                                losses=losses,sign_p=round(p,5)))
    return result

def bounds(data):
    out = []
    for a in arms+["null"]:
        for tag,sets in {"all":"shtewm","original":"she","original51":"shem","sht":"sht","stress":"w","dev":"d"}.items():
            sub = [r for r in data if r["arm"]==a and
                   (groups[r["suite"]] in sets or (sets=="d" and r["file"] in ("ex1-brief","p1-practice")))]
            worst = max(sub,key=lambda r:float(r["wall_us"]))
            ratio = max(sub,key=lambda r:float(r["wall_us"])/int(r["cap_ms"]))
            peak = max(sub,key=lambda r:int(r["peak_ws"]))
            out.append(dict(arm=a,scope=tag,n=len(sub),min_ram=min(int(r["ram_mib"]) for r in sub),
                        over=sum(float(r["wall_us"])>int(r["cap_ms"])*1000 for r in sub),
                        worst=worst["file"],max_ms=round(float(worst["wall_us"])/1000,3),
                        closest=ratio["file"],pct_cap=round(float(ratio["wall_us"])/int(ratio["cap_ms"])/10,2),
                        peak=peak["file"],ws_mib=round(int(peak["peak_ws"])/2**20,3),
                        commit_mib=round(max(int(r["peak_commit"]) for r in sub)/2**20,3)))
    write("bounds",out)
    print("min RAM MiB",min(r["min_ram"] for r in out))
    for r in out:
        if r["scope"]=="all":
            print(r)

if __name__=="__main__":
    all_blocks,all_files = [],[]
    for mode in ["cold","warm"]:
        rows = read(mode)
        if mode=="cold":
            assert len(rows)==5445
            rows += read("mix")
            assert len(rows)==5535
            bounds(rows)
        else:
            assert len(rows)==3095
        blocks,files = heat(rows,mode)
        all_blocks.extend(blocks)
        all_files.extend(files)
    write("blocks",all_blocks)
    write("per-file",all_files)
    summary = summarize(all_blocks)
    write("summary",summary)
    for r in summary:
        if r["metric"]=="cpu_us" and r["arm"]!="1Y":
            print(*(r[k] for k in ("mode","set","arm","base","net","gain","heats","wins","ties","losses")))

