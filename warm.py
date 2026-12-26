"""Timed calls to unmodified solve(bytes). No process or main-wrapper costs."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import ctypes as ct
import itertools, json, random, runpy, time
from review import WORK,DATA,GROUPS,NAMES,pin,gate,k,U64,PTR,ok,sha

def cycles():
    c=U64()
    ok(k.QueryProcessCycleTime(PTR(-1),ct.byref(c)))
    return c.value

def one(arm,solve,names,reps):
    samples={name:0 for name in names}
    mem=gate()
    clock=time.process_time_ns
    wall=time.perf_counter_ns
    last={}
    t0=clock()
    start=wall()
    c0=cycles()
    for _ in range(reps):
        for name in names:
            before=wall()
            last[name]=solve(inputs[name])
            samples[name]+=wall()-before
    dc=cycles()-c0
    dt=wall()-start
    cpu=clock()-t0
    if arm!="N":
        for name,out in last.items():
            assert out.split()==refs[name],(arm,name)
    return [mem,cpu,dt,dc,samples]

if __name__=="__main__":
    pin()
    rng=random.Random(342735)
    inputs={n:(WORK/"inputs"/n/(n+".in")).read_bytes() for n in NAMES}
    refs={n:(WORK/"refs"/(n+".out")).read_bytes().split() for n in NAMES}
    arms={a:runpy.run_path(str(WORK/a/"main.py"))["solve"] for a in "AB"}
    arms["N"]=lambda b:None
    partitions=["synthetic","holdout","stress","boundary","public"]
    orders=list(itertools.permutations("ABN"))*2
    rng.shuffle(orders)
    reps=20
    with (DATA/"warm.jsonl").open("x",encoding="ascii",newline="\n") as log:
        for i,order in enumerate([("B","N","A")]+orders,-1):
            rng.shuffle(partitions)
            for group in partitions:
                for arm in order:
                    num=1 if i<0 else reps
                    result=one(arm,arms[arm],GROUPS[group],num)
                    print(json.dumps([i,group,arm,num]+result,separators=(",",":")),file=log,flush=True)
            print(time.strftime("%H:%M:%S"),i,gate(),flush=True)
