"""Single-process screen of the algorithms on the public files."""
from check import gate, digest, SOURCE, HERE, read_inputs
from pathlib import Path
from time import perf_counter_ns
from statistics import median
import ctypes
import json
import runpy
import sys


def variant(src, original, replacement):
    assert src.count(original) == 1
    scope = {"__name__": "experiment"}
    exec(compile(src.replace(original, replacement), "experiment", "exec"), scope)
    return scope["solve"]


def main():
    assert ctypes.windll.kernel32.SetProcessAffinityMask(ctypes.c_void_p(-1), 1 << 6)
    low = gate()
    program = runpy.run_path(str(SOURCE))
    src = SOURCE.read_text()
    solvers = {
        "whole": runpy.run_path(str(HERE/"whole.py"))["solve"],
        "walk": program["walk"],
        "tile_only": variant(src, "if steps >= 96 and", "if False and"),
        "no_column_cuts": variant(src, "if degree == 4 and w >= 128", "if False and w >= 128"),
        "selected": program["solve"],
    }
    kit = Path(sys.argv[1])
    examples = {}
    for f in sorted((kit/"examples"/"input").glob("*.in")):
        data = list(read_inputs(f.read_bytes()))
        expected = list(map(int, (kit/"examples"/"reference"/(f.stem+".out")).read_bytes().splitlines()))
        examples[f.stem] = data, expected
    records = {key: {k: [] for k in solvers} for key in examples}
    order = list(solvers)
    for rep in range(6):
        for key, (cases, expected) in examples.items():
            for name in order:
                low = min(low, gate())
                solve = solvers[name]
                start = perf_counter_ns()
                answers = [n for case in cases for n in solve(*case)]
                ms = (perf_counter_ns()-start) / 1e6
                assert answers == expected
                if rep:
                    records[key][name].append(round(ms, 4))
        order = order[1:]+order[:1]
    summary = {key: {k: median(samples) for k, samples in rows.items()}
               for key, rows in records.items()}
    result = {"main": digest(SOURCE.read_bytes()), "min_free_mib": low, "logical_cpu": 6,
              "raw_ms": records, "medians_ms": summary}
    print(json.dumps(summary, indent=2))
    (HERE/"warm.json").write_text(json.dumps(result, indent=2)+"\n", newline="\n")


if __name__ == "__main__":
    main()
