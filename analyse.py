"""Read immutable observations only. Runs anywhere with stock Python >=3.10."""
import csv
import json
from collections import Counter, defaultdict
from math import comb
from pathlib import Path
from random import Random
from statistics import mean, median

D=Path(__file__).resolve().parent/"evidence"
def read(filename):
    return json.loads((D/filename).read_bytes())
def rows(filename):
    return list(map(json.loads,(D/filename).read_bytes().splitlines()))
def write(name,data):
    (D/name).write_text(json.dumps(data,indent=2,ensure_ascii=False)+"\n",encoding="utf-8",newline="\n")
def table(name,fields,data):
    with (D/name).open("w",encoding="ascii",newline="") as f:
        w=csv.writer(f,lineterminator="\n")
        w.writerow(fields)
        w.writerows(data)
def trim(v):
    return mean(sorted(v)[1:-1])
def bound(x):
    return [min(x),max(x)]
def summarize(pairs):
    a,b=zip(*pairs)
    delta=[x-y for x,y in pairs]
    pos=sum(d>0 for d in delta)
    neg=sum(d<0 for d in delta)
    nz=pos+neg
    rng=Random(23142)
    bs=sorted(mean(rng.choices(delta,k=len(delta))) for _ in range(10000))
    return dict(A=mean(a),B=mean(b),delta=mean(delta),median=median(delta),
                pct=100*mean(delta)/mean(a) if mean(a)>0 else None,
                wins_ties_losses_B=[pos,len(delta)-nz,neg],
                wins_B_over_3pct=sum(x>0 and y<0.97*x for x,y in pairs),
                p_B_sign=sum(comb(nz,i) for i in range(pos,nz+1))/2**nz,
                range=bound(delta),bootstrap_mean95=[bs[249],bs[9749]],pairs=pairs)
def score(values):
    return trim(values["A"])-median(values["N"]),trim(values["B"])-median(values["N"])

if __name__=="__main__":
    proof=read("proof.json")
    groups=defaultdict(list)
    for name in proof["files"]:
        if name.startswith("synthetic"):
            key="synthetic"
        elif name in ("ex1-brief","ex2-edges","p1-practice"):
            key="public"
        elif name.endswith("-0"):
            key="stress"
        elif name in ("large","loose","pairs"):
            key="holdout"
        else:
            key="boundary"
        groups[key].append(name)
    bits={k:[k] for k in groups}
    bits.update(fixed=["synthetic","public","stress"],all=list(groups))
    groups["fixed"]=sum((groups[g] for g in bits["fixed"]),[])
    groups["all"]=list(proof["files"])
    assert [len(groups[g]) for g in ("synthetic","fixed","boundary","holdout","all")]==[10,17,10,3,30]
    assert all(proof["groups"][g]["occurrences"]==sum(proof["files"][n]["count"] for n in files) for g,files in groups.items())
    cold=rows("cold.jsonl")
    warm=rows("warm.jsonl")
    assert len(cold)==5040 and len(warm)==195
    by_key={}
    hot={}
    outputs=defaultdict(set)
    pername=defaultdict(list)
    for row in cold:
        h,r,a,n,free,wall,user,kernel,cyc,ws,page,digest=row
        assert free>=1536 and cyc>0 and ws>0
        by_key[h,r,a,n]=[(user+kernel)/1e6,cyc/1e6,wall/1e6]
        if a!="N":
            outputs[n].add(digest)
        if r:
            pername[a,n].append(by_key[h,r,a,n])
    assert all(len(outputs[n])==1 for n in groups["all"])
    assert len(by_key)==5040
    perwarm=defaultdict(list)
    for i,g,a,num,free,cpu,wall,cyc,each in warm:
        assert set(each)==set(groups[g]) and free>=1536 and num==(1 if i<0 else 20)
        hot[i,g,a]=[cpu/num/1e6,cyc/num/1e6,wall/num/1e6]
        if i>=0:
            for n,v in each.items():
                perwarm[a,n].append(v/num/1e6)
    assert len(hot)==195
    stats={}
    sheet=[]
    for g,names in groups.items():
        stats[g]={}
        for m,unit in enumerate(("cpu_ms","Mcycles","wall_ms")):
            measures=defaultdict(list)
            for i in range(12):
                v={a:sum(hot[i,k,a][m] for k in bits[g]) for a in "ABN"}
                if m==2:
                    v["N"]=0
                measures["warm"].append((v["A"]-v["N"],v["B"]-v["N"]))
                if i%2 and g!="synthetic":
                    continue
                for rounds in (5,6):
                    q={a:[sum(by_key[i,r,a,n][m] for n in names) for r in range(1,rounds+1)] for a in "ABN"}
                    if m==2:
                        q["N"]=[0]*rounds
                    pair=score(q)
                    if rounds==6:
                        measures["cold_untrimmed"].append((mean(q["A"])-median(q["N"]),mean(q["B"])-median(q["N"])))
                    measures["cold"+str(rounds)].append(pair)
                    if m==0:
                        sheet.append([g,i,rounds,median(q["N"]),*pair,pair[0]-pair[1],*q["A"],*([""]*(6-rounds)),*q["B"],*([""]*(6-rounds)),*q["N"]])
            stats[g][unit]={key:summarize(pairs) for key,pairs in measures.items()}
    table("heats.csv",["group","heat","rounds","null_median_ms","A_net_ms","B_net_ms","A_minus_B_ms"]+
          [f"{a}{r}_gross_ms" for a in "ABN" for r in range(1,7)],sheet)
    detail=[]
    for n in groups["all"]:
        row=[n,proof["files"][n]["count"],len(pername["A",n])]
        for metric in range(4):
            v={}
            for arm in "ABN":
                v[arm]=mean(perwarm[arm,n]) if metric==3 else mean(r[metric] for r in pername[arm,n])
            adj=v["N"] if metric<2 else 0
            row.extend(round(x,6) for x in [v["A"]-adj,v["B"]-adj,v["A"]-v["B"]])
        for arm in "AB":
            samples=[r for r in cold if r[2:4]==[arm,n]]
            row+=[max(r[5] for r in samples)/1e6,max(r[9] for r in samples)]
        detail.append(row)
    table("files.csv",["file","puzzles","timed_per_arm"]+[f"{m}_{a}" for m in ("cold_net_mean_cpu_ms","cold_net_mean_Mcycles","cold_mean_wall_ms","warm_mean_wall_ms") for a in ("A","B","A_minus_B")]+
          [f"{a}_{m}" for a in ("A","B") for m in ("max_wall_ms","max_peak_ws_bytes")],detail)
    peaks={}
    for a in "ABN":
        t=[r for r in cold if r[2]==a]
        peaks[a]=dict(count=len(t),max_wall_ms_file_heat_round=max([r[5]/1e6,r[3],r[0],r[1]] for r in t),
                      max_ws_file=max([r[9],r[3]] for r in t),max_pagefile=max(r[10] for r in t),
                      zero_cpu=sum(r[6]+r[7]==0 for r in t),over_limit=sum(r[5]>1300e6 for r in t),
                      qual_proxy_mean_ms=mean(r[5]/1e6 for r in t if r[0]==0 and r[1]<2 and r[3] in groups["synthetic"]))
    write("summary.json",dict(peaks=peaks,min_ram=min(row[4] for row in warm+cold),same_output_hashes={n:next(iter(outputs[n])) for n in groups["all"]},groups=stats))
    print(peaks)
    for g in ("synthetic","all","fixed","boundary","holdout","public","stress"):
        for metric in ("cpu_ms","Mcycles","wall_ms"):
            for version in ("warm","cold5","cold6","cold_untrimmed"):
                s=stats[g][metric][version]
                print(g,metric,version,"A %.4f B %.4f D %.4f (%.3f%%) med %.4f"%(s["A"],s["B"],s["delta"],s["pct"] or 0,s["median"]),s["wins_ties_losses_B"],"95",*[round(x,4) for x in s["bootstrap_mean95"]])
