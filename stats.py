"""Rebuild the report numbers from the three CSVs, no timing run needed."""
from collections import Counter, defaultdict
import csv
from itertools import permutations
import json
from math import sqrt
from pathlib import Path
from statistics import mean, median, stdev

E = Path(__file__).resolve().parent / "evidence"
files = set(json.loads((E/"oracle.json").read_bytes()))


def read(mode):
    with (E/(mode+".csv")).open(newline="") as f:
        rows = [{k: (v if k in ("file", "order", "who") else int(v))
                 for k, v in row.items()} for row in csv.DictReader(f)]
    # Validate left-to-right order and multiplicity before looking at results.
    cold = mode.startswith("cold")
    who = "ABN" if cold else "AB"
    units = defaultdict(list)
    orders = defaultdict(Counter)
    for row in rows:
        key = row["file"]
        assert key in files and row["ram_mib"] >= 1536
        if cold:
            i, j = row["heat"], row["round"]
            assert i in range(6) and j in range(6)
        else:
            i, j = row["pair"], 1
            assert i in range(24) and row["reps"] == 2
        units[i, j, key].append((row["order"], row["who"]))
        if j and row["who"] == "A":
            orders[key][row["order"]] += 1
    assert len(units) == len(files) * (36 if cold else 24)
    for obs in units.values():
        order = obs[0][0]
        assert sorted(order) == list(who) and obs == [(order, x) for x in order]
    for key in files:
        assert orders[key] == {"".join(p): 5 if cold else 12 for p in permutations(who)}
        if cold:
            for heat in range(6):
                assert len({units[heat, j, key][0][0] for j in range(6)}) == 6
        else:
            for i in range(0, 24, 2):
                assert units[i, 1, key][0][0] == units[i+1, 1, key][0][0][::-1]
    print(mode, len(rows), "rows checked, minimum available MiB", min(r["ram_mib"] for r in rows))
    return rows


def summarize(label, blocks, verbose=False):
    # Paired differences in units of B's overall mean. Approximate t interval
    # for block differences, treating adjacent warm pairs as one order block.
    a, b = zip(*blocks)
    delta = [y-x for x,y in blocks]
    n = len(delta)
    avg = mean(b)
    assert avg > 0
    radius = {6: 2.570582, 12: 2.200985}[n]*stdev(delta)/sqrt(n)
    gain = 100 * mean(delta)/avg
    width = 100 * radius/avg
    wins = sum(x > 0 for x in delta)
    passed = sum(0 < x < .97*y for x, y in blocks)
    print(f"{label:26} A {mean(a):10.3f} B {avg:10.3f} gain {gain:+7.2f}%"
          f" [{gain-width:+.2f}, {gain+width:+.2f}] wins {wins}/{n} >3% {passed}/{n}")
    if verbose:
        print("  A,B by block:", "  ".join(f"{x:.3f},{y:.3f}" for x,y in blocks))


def cold_blocks(rows, col, scale, method="net"):
    sums = defaultdict(int)
    for row in rows:
        if row["round"]:
            sums[row["heat"], row["who"], row["round"]] += row[col]
    result = []
    for heat in range(6):
        def times(who):
            return sorted(sums[heat, who, j]/scale for j in range(1, 6))
        control = median(times("N")) if method == "net" else 0
        def score(who):
            samples = times(who)
            return mean(samples[1:-1] if method == "net" else samples) - control
        result.append((score("A"), score("B")))
    return result


def warm_blocks(rows, col, scale):
    sums = defaultdict(int)
    for row in rows:
        sums[row["pair"]//2, row["who"]] += row[col]
    return [tuple(sums[i, who]/(4*scale) for who in "AB") for i in range(12)]


def main():
    cold, cold2, warm = read("cold"), read("cold2"), read("warm")
    for name, col, scale in (("CPU ms", "cpu_100ns", 10000), ("Mcycles", "cycles", 10**6),
                             ("wall ms", "wall_ns", 10**6)):
        first, second = [cold_blocks(c, col, scale) for c in (cold, cold2)]
        summarize("cold net "+name, first, col == "cpu_100ns")
        summarize("cold2 net "+name, second, col == "cpu_100ns")
        summarize("both net "+name, first+second)
        summarize("both gross "+name, cold_blocks(cold, col, scale, "gross")
                  + cold_blocks(cold2, col, scale, "gross"))
        summarize("warm "+name, warm_blocks(warm, col, scale), col == "cpu_100ns")
    for who in "ABN":
        samples = [row for row in cold+cold2 if row["who"] == who]
        print(who, "max wall ms", max(r["wall_ns"] for r in samples)/1e6,
              "max peak MiB", max(r["peak_bytes"] for r in samples)/2**20,
              "wall >1500 ms", sum(r["wall_ns"] > 1_500_000_000 for r in samples))
    labels = sorted({f.split("_")[0] for f in files}) + ["first628", "all_except_public"]
    for label in labels:
        def take(row):
            if label == "first628":
                return not row["file"].startswith("new_")
            if label == "all_except_public":
                return not row["file"].startswith("public_")
            return row["file"].startswith(label+"_")
        c, c2, w = [list(filter(take, r)) for r in (cold, cold2, warm)]
        # Net CPU can be zero or negative for very short public examples.
        for name, col, scale in (("CPU ms", "cpu_100ns", 10000), ("Mcycles", "cycles", 1e6)):
            blocks = cold_blocks(c, col, scale)+cold_blocks(c2, col, scale)
            if mean(y for _, y in blocks) > 0:
                summarize(label+" cold "+name, blocks)
            else:
                print(label, "cold", name, "undefined", blocks)
            summarize(label+" warm "+name, warm_blocks(w, col, scale))


if __name__ == "__main__":
    main()
