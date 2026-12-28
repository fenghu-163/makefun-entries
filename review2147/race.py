"""Whole-suite ordering, raw counters from the unchanged Windows process harness."""
import csv
import json
from pathlib import Path
import random
import sys
import time

HEADER = 'block round slot tag case cpu_ns wall_ns cycles peak_bytes kernel_ns before after'.split()


def order(names):
    for b in (1, 2):
        for r in range(-2, 9):
            tags = list('BPMR' if r < 0 else 'BPMRN')
            random.Random(831284 + r).shuffle(tags)
            if b == 2:
                tags.reverse()
            for slot, tag in enumerate(tags):
                for name in names:
                    yield b, r, slot, tag, name


def run(t, measure, stage, gate):
    out = t.OUT
    names = list(t.CASES)
    assert len(names) == 43
    files = [t.W / 'input' / k / (k + '.in') for k in names]
    hashes = stage()
    for what in ('exact', 'public'):
        assert json.loads((out / (what + '.json')).read_bytes())['programs'] == hashes
    for name, p in zip(names, files):
        gate()
        assert list(p.parent.iterdir()) == [p]
        assert t.digest(p.read_bytes()) == t.CASES[name]['sha']
    exe = Path(sys.executable)
    t.save('host', dict(python=sys.version, cpu=t.c.CPU, executable=t.digest(exe.read_bytes()),
                        platform=sys.platform, affinity_mask=1 << t.c.CPU))
    fn = out / 'race.csv'
    epoch = str(time.time_ns())
    with fn.open('x', encoding='utf8', newline='') as f:
        writer = csv.writer(f, lineterminator='\n')
        writer.writerow(HEADER)
        for b, r, slot, tag, name in order(names):
            free = gate(f'block {b} round {r}' if slot == 0 and name == names[0] else '')
            expected = t.CASES[name]['expected'].encode()
            raw = measure.cold(tag, name, expected, f'{epoch}-{b}-{r}')
            writer.writerow([b, r, slot, tag, name, *raw, free, t.sample()])
            f.flush()
            assert raw[1] < 1_500_000_000 and raw[3] < 1024 * 1024**2
