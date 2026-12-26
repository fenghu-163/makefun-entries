"""Separate replay of the 10-board historical wall-time claim, never a vote on A/B."""
from pathlib import Path
import json
import itertools
import runpy
import statistics
import sys
import time

sys.dont_write_bytecode = True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from check import room, digest, load, W, EV, ROOT, save

v1 = ROOT/'history/v1.py'
assert digest(v1.read_bytes())=='ee99b2b3b6a6bb5d48348c37a25418fd2d5b118f38f69e84e06a3bbd4dad3ab0'
solvers = {tag:load(tag).solve for tag in 'AB'} | {'V':runpy.run_path(str(v1))['solve']}
cases = json.loads((EV/'checks.json').read_bytes())['cases']
times = {}
for name,c in cases.items():
    if c['group']!='orig':
        continue
    data = (W/'input'/name/(name+'.in')).read_bytes()
    assert digest(data)==c['sha']
    times[name]={tag:[] for tag in solvers}
    for order in itertools.permutations('ABV'):
        for tag in order:
            room()
            solve=solvers[tag]
            t=time.perf_counter_ns()
            answer=solve(data)
            elapsed=time.perf_counter_ns()-t
            assert answer.decode()==c['expected']
            times[name][tag].append(elapsed/1e6)
assert len(times)==10
sums = {t:sum(statistics.median(vals[t]) for vals in times.values()) for t in solvers}
shares = {t:100*sum(statistics.median(times[k][t]) for k in ['soup381','soup299','soup173'])/sums[t]
          for t in solvers}
ratios={t:sums['V']/sums[t] for t in 'AB'}
save('historical.json',dict(wall_ms=times,sum_medians_ms=sums,three_board_pct=shares,vs_v1=ratios))
print(sums,shares,ratios)

