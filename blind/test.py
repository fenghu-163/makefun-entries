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
OUT = BASE
OUT.mkdir(exist_ok=True)
WORK = BASE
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


def encoded(answers):
    return b"".join(b"%d\n" % x for x in answers)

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
        sets.setdefault(ix,[]).extend(zip(rows,answers,strict=True))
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
            reps = min(40,max(1,round(100/(sum(pilot)/2))))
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



if __name__ == "__main__" and sys.argv[1] in ("cold","new"):
    import itertools
    expected=load("expected.json")
    if sys.argv[1]=="new": expected=load("new.json")
    orders=list(itertools.permutations("ABN"))
    with (OUT/(sys.argv[1]+".csv")).open("w") as f:
        print("block,round,file,who,cpu_ms,wall_ms,peak_ws_bytes,cycles,available_mib",file=f)
        for block in range(5):
            for r,order in enumerate(["AB","BA"] if not block else orders[::1 if block%2 else -1]):
                for who in order:
                    for ix,ans in expected.items():
                        print(block,r,ix,who,*cold_one(who,ix,ans),sep=",",file=f,flush=True)
                print(block,r,min(observations),flush=True)
