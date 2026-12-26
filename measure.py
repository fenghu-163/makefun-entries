"""Windows host only. Run after check.py, never ship with an entry."""
import csv
import ctypes as ct
import gc
from hashlib import sha1, sha256
from itertools import permutations
import json
import os
import random
import subprocess
import sys
import time

import check as audit
from check import WORK, OUT, K, SELF, gate

SEED = 54011227
HEATS = 6
PAIRS = 24
REPS = 2


def costs(handle):
    times = (ct.c_uint64 * 4)()
    cycles = ct.c_uint64()
    assert K.GetProcessTimes(handle, *(ct.byref(times, 8*i) for i in range(4)))
    assert K.QueryProcessCycleTime(handle, ct.byref(cycles))
    return times[2] + times[3], cycles.value


def process(key, who, answers):
    mib = gate()
    filename = audit.filename(key)
    out = WORK / "output" / (filename[:-3] + ".out")
    out.write_bytes(b"unwritten")
    env = dict(os.environ, MAKEFUN_INPUT_DIR=str(WORK/key),
               MAKEFUN_OUTPUT_DIR=str(out.parent), MAKEFUN_BOT_DIR=str(WORK/who))
    cmd = [sys.executable, "-P", "-s", str(WORK/who/"main.py")]
    t = time.perf_counter_ns()
    with subprocess.Popen(cmd, env=env, cwd=WORK, stdin=subprocess.DEVNULL,
                          stdout=subprocess.PIPE, stderr=subprocess.STDOUT) as p:
        result = p.communicate(timeout=12)[0]
        wall = time.perf_counter_ns()-t
        assert not result and p.returncode == 0, (who, key, result)
        h = ct.c_void_p(int(p._handle))
        cpu, cycles = costs(h)
        mem = (ct.c_uint64 * 10)()
        assert K.K32GetProcessMemoryInfo(h, mem, ct.sizeof(mem))
    assert out.read_bytes() == (answers if who != "N" else b"unwritten"), (who, key)
    return cpu, cycles, wall, mem[1], mib


def cold(data, name, seed):
    # Rotate *which* of six permutations is untimed, once per file per heat.
    # The other five are independently shuffled. Every file gets exactly five
    # measured observations in each of the six A/B/null orders.
    rng = random.Random(seed)
    perms = ["".join(p) for p in permutations("ABN")]
    offset = {k: rng.sample(perms, len(perms)) for k in data}
    answer = {k: audit.answers(v) for k, v in data.items()}
    with (OUT/(name+".csv")).open("w", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow("heat,round,file,order,who,cpu_100ns,cycles,wall_ns,peak_bytes,ram_mib".split(","))
        for heat in range(HEATS):
            plan = {}
            for key in data:
                skip = offset[key][heat]
                plan[key] = [skip] + rng.sample([p for p in perms if p != skip], 5)
            for rnd in range(6):
                for key in rng.sample(list(data), len(data)):
                    order = plan[key][rnd]
                    for who in order:
                        writer.writerow([heat, rnd, key, order, who, *process(key, who, answer[key])])
                f.flush()
                print(name, heat, rnd, "min MiB", audit.low, flush=True)


def warm(data):
    solvers = audit.load_solvers()
    groups = {k: list(zip(audit.cases((WORK/k/audit.filename(k)).read_bytes()), v, strict=True))
              for k, v in data.items()}
    rng = random.Random(SEED+1)
    gc.disable()

    def timed(key, who, reps):
        mib = gate()
        rows, solve = groups[key], solvers[who]
        t = time.perf_counter_ns()
        cpu0, cyc0 = costs(SELF)
        for _ in range(reps):
            for puzzle, answer in rows:
                if solve(*puzzle) != answer:
                    raise AssertionError((key, who, puzzle))
        cpu1, cyc1 = costs(SELF)
        return cpu1-cpu0, cyc1-cyc0, time.perf_counter_ns()-t, mib

    for key in data:
        for who in "AB":
            timed(key, who, 1)
    with (OUT/"warm.csv").open("w", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow("pair,file,order,who,reps,cpu_100ns,cycles,wall_ns,ram_mib".split(","))
        for pair in range(PAIRS):
            if pair % 2 == 0:
                order = {k: rng.choice(("AB", "BA")) for k in groups}
            else:
                order = {k: p[::-1] for k, p in order.items()}
            for key in rng.sample(list(data), len(data)):
                for who in order[key]:
                    writer.writerow([pair, key, order[key], who, REPS, *timed(key, who, REPS)])
            f.flush()
            print("warm", pair, "min MiB", audit.low, flush=True)


def main(mode):
    first = gate()
    blobs = json.loads((OUT/"blobs.json").read_bytes())
    for name, expected in blobs.items():
        file = WORK/name.removeprefix("blind/")
        b = file.read_bytes()
        assert sha1(b"blob %d\0" % len(b) + b).hexdigest() == expected, name
    oracle = (OUT/"oracle.json").read_bytes()
    assert sha256(oracle).hexdigest() == json.loads((OUT/"checks.json").read_bytes())["oracle_sha256"]
    data = json.loads(oracle)
    assert len(data) == 29
    for key in data:
        assert [p.name for p in (WORK/key).iterdir()] == [audit.filename(key)]
    print(mode, sys.version, "mask", audit.CORE, "start MiB", first, flush=True)
    start = time.time()
    seed = SEED + {"cold": 0, "warm": 1, "cold2": 2}[mode]
    if mode == "warm":
        warm(data)
    else:
        cold(data, mode, seed)
    audit.save(mode+".json", {"python": sys.version, "mask": audit.CORE, "start_mib": first,
               "min_mib": audit.low, "start": start, "finish": time.time(), "seed": seed})


if __name__ == "__main__":
    main(sys.argv[1])
