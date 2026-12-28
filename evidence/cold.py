"""Windows process experiment. Never include evidence/ in the contest entry."""
import ctypes as C
import json
import os
import subprocess
import sys
import time
from pathlib import Path
from statistics import mean, median
from check import SOURCE, HERE, digest, encode, gate, held, reference

kernel = C.windll.kernel32
handle = C.c_void_p
number = C.c_ulonglong
CLOCKS = ("cpu_ms", "wall_ms", "Mcycles")
CORE = 6
ROUNDS = 8


def run(command, cwd, source):
    env = {k: v for k, v in os.environ.items() if not k.startswith("PYTHON")}
    env["MAKEFUN_BOT_DIR"] = str(source.parent)
    start = time.perf_counter_ns()
    p = subprocess.Popen(command + [str(source)], cwd=cwd, env=env,
                         stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    out, err = p.communicate(timeout=10)
    wall = (time.perf_counter_ns() - start) / 1e6
    assert p.returncode == 0 and not out and not err, (p.returncode, out, err)
    process = handle(int(p._handle))
    creation, end, kernel_time, user, cycles = [number() for _ in range(5)]
    assert kernel.GetProcessTimes(process, C.byref(creation), C.byref(end),
                                  C.byref(kernel_time), C.byref(user))
    assert kernel.QueryProcessCycleTime(process, C.byref(cycles))
    return [round((kernel_time.value + user.value) / 10000, 5),
            round(wall, 5), round(cycles.value / 1e6, 5)]


def report(clocks):
    cases = list(clocks)
    summary = {}
    for label, group in [(s, [s]) for s in cases] + [("official", cases[:-1])]:
        summary[label] = {}
        for i, key in enumerate(CLOCKS):
            suites = {s: [sum(clocks[f][s][r][i] for f in group)
                          for r in range(1, ROUNDS+1)] for s in clocks[group[0]]}
            control = median(suites["null"])
            summary[label][key] = {
                name: {
                    "median": round(median(rows), 4),
                    "max": round(max(rows), 4),
                    "net5": round(mean(sorted(rows[:5])[1:-1])-median(suites["null"][:5]), 4),
                    "net8": round(mean(sorted(rows)[1:-1])-control, 4),
                } for name, rows in suites.items()
            }
    return summary


def main():
    kit = Path(sys.argv[1])
    assert os.name == "nt" and sys.version_info[:2] == (3, 13)
    assert kernel.SetProcessAffinityMask(handle(-1), 1 << CORE)
    low = gate()
    files = {}
    for file in sorted((kit/"examples"/"input").glob("*.in")):
        files[file.stem] = (file.read_bytes(),
                            (kit/"examples"/"reference"/(file.stem+".out")).read_bytes())
    tests = list(held())
    expected = [n for case in tests for n in reference(case)]
    files["held"] = (b"".join(map(encode, tests)), ("\n".join(map(str, expected))+"\n").encode())
    first = subprocess.check_output(["git", "show", "382b709a6814fa934aa5b1bfaf49d9aff4bbd006:main.py"],
                                    cwd=SOURCE.parent)
    programs = {"selected": SOURCE.read_bytes(), "whole": (HERE/"whole.py").read_bytes(),
                "first": first, "null": b"pass\n"}
    command = [sys.executable, "-P", "-s"]
    clocks = {s: {p: [] for p in programs} for s in files}
    mask = kernel.GetLogicalDrives()
    letter = next(chr(65+i)+":" for i in range(25, 10, -1) if not (mask>>i & 1))
    folder = Path.cwd() / ("bench-" + str(time.time_ns()))
    folder.mkdir()
    root = Path(letter + "\\")
    # Give the unchanged entry absolute /input and /output on a private drive.
    # Only a newly created benchmark directory is mapped. Leave it on disk.
    subprocess.run(["subst.exe", letter, str(folder)], check=True)
    try:
        for name in ("input", "output", "work", *programs):
            (root/name).mkdir()
        for name, content in programs.items():
            (root/name/"main.py").write_bytes(content)
        for round_id in range(ROUNDS + 1):
            for j, (case, (data, expected)) in enumerate(files.items()):
                inp = root/"input"/(case+".in")
                out = root/"output"/(case+".out")
                inp.write_bytes(data)
                order = list(programs)
                shift = (round_id+j) % len(order)
                for kind in order[shift:]+order[:shift]:
                    low = min(low, gate())
                    assert not list((root/"output").iterdir())
                    row = run(command, root/"work", root/kind/"main.py")
                    clocks[case][kind].append(row)
                    if kind != "null":
                        assert out.read_bytes() == expected, (case, kind, round_id)
                        out.unlink()
                inp.unlink()
    finally:
        subprocess.run(["subst.exe", letter, "/D"], check=True)
    results = dict(runtime=sys.version, logical_core=CORE, min_free_mib=low,
                   sha256={name: digest(p) for name, p in programs.items()},
                   inputs={name: digest(x[0]) for name, x in files.items()},
                   outputs={name: digest(x[1]) for name, x in files.items()},
                   one_warmup_then_timed=ROUNDS, order=CLOCKS, raw=clocks, summary=report(clocks))
    (HERE/"cold.json").write_text(json.dumps(results, indent=2)+"\n", newline="\n")
    print(json.dumps(results["summary"], indent=1))


if __name__ == "__main__":
    main()
