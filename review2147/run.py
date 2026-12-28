"""Run from the review tree with Python 3.13 -B -P -s review2147/run.py ACTION..."""
import csv
import datetime as dt
from pathlib import Path
import sys
import time

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path[:0] = [str(HERE), str(ROOT / 'ultra'), str(ROOT)]
import trial as t
import measure

OUT = HERE / 'results'
OUT.mkdir(exist_ok=True)
t.OUT = OUT
t.RAM = OUT / 'ram.csv'
W = t.W
assert sys.flags.safe_path and sys.flags.no_user_site and __debug__
assert t.c.K32.GetCurrentProcessorNumber() == t.c.CPU


def gate(label=''):
    last = 0
    while True:
        mib = t.sample()
        if label or mib < 1536:
            now = dt.datetime.now().astimezone().isoformat(timespec='seconds')
            with t.RAM.open('a', newline='') as f:
                csv.writer(f, lineterminator='\n').writerow((now, label, mib))
            if mib >= 1536 or time.monotonic() - last >= 30:
                print(now, label, mib, 'MiB', 'ready' if mib >= 1536 else 'waiting', flush=True)
                last = time.monotonic()
        if mib >= 1536:
            return mib
        time.sleep(10 if mib >= 1024 else 60)


t.gate = gate


def stage():
    hashes = t.stage()
    assert (W / 'R/main.py').read_bytes() == (ROOT / 'ultra/shortlist/main.py').read_bytes()
    assert (W / 'B/main.py').read_bytes() == (ROOT / 'blind/B.py').read_bytes()
    return hashes


if __name__ == '__main__':
    for action in sys.argv[1:]:
        gate('start ' + action)
        hashes = stage()
        if action == 'exact':
            t.exact()
        elif action == 'grade':
            t.grade()
        elif action == 'cold':
            import race
            race.run(t, measure, stage, gate)
        elif action == 'edge':
            import edge
            edge.run(t, gate)
        else:
            raise ValueError(action)
        gate('end ' + action)
