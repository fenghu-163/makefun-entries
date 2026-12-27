"""Recalculate timing tables from the raw measurements with no external dependencies."""
from collections import defaultdict
import csv
import json
from pathlib import Path
from statistics import mean, median


OUT = Path(__file__).resolve().parent / 'evidence'
NAMES = ('trial', 'line', 'queue')


def table(rows, mode, stat):
    sums = defaultdict(float)
    factor = dict(cpu_100ns=1e4, cycles=1e6, wall_ns=1e6)[stat]
    for row in rows:
        sums[int(row['block']), int(row['round']), row['who']] += int(row[stat]) / factor
    result = {}
    for name in NAMES:
        if mode == 'cold':
            net = []
            for blk in range(1, 5):
                entry = [sums[blk, r, name] for r in range(1, 6)]
                control = [sums[blk, r, 'null'] for r in range(1, 6)]
                net.append(mean(sorted(entry)[1:-1]) - median(control))
        else:
            net = [sums[0, r, name] for r in range(1, 7)]
        result[name] = dict(blocks=net, average=mean(net))
        if name != 'trial':
            base = result['trial']
            result[name].update(wins=sum(a < b for a,b in zip(net, base['blocks'])),
                                saved_pct=100*(base['average'] - mean(net))/base['average']
                                if base['average'] else None)
    return result


def analyze(mode):
    with (OUT / (mode+'.csv')).open() as f:
        data = list(csv.DictReader(f))
    count = (2*3 + 4*6*4) if mode == 'cold' else 7*3
    assert len(data) == 29*count
    assert len({(r['block'], r['round'], r['who'], r['file']) for r in data}) == len(data)
    result = {}
    for label, predicate in {
        'all': lambda file: True,
        'first24': lambda file: not file.startswith('new_'),
        'added5': lambda file: file.startswith('new_'),
        'heavy6': lambda file: 'heavy' in file,
        'public2': lambda file: file.startswith('public_'),
    }.items():
        rows = [r for r in data if predicate(r['file'])]
        part = dict(files=len({r['file'] for r in rows}), min_mib=min(int(r['available_mib']) for r in rows))
        for stat in ('cpu_100ns', 'cycles', 'wall_ns'):
            unit = dict(cpu_100ns='cpu_ms', cycles='megacycles', wall_ns='wall_ms')[stat]
            part[unit] = table(rows, mode, stat)
        if mode == 'cold':
            for name in NAMES:
                who = [r for r in rows if r['who'] == name]
                assert len(who) == part['files']*26
                part[name] = dict(qual_ms=sum(int(r['wall_ns']) for r in who if r['block']=='0')/2e6,
                                  peak_bytes=max(int(r['peak_bytes']) for r in who),
                                  max_ms=max(int(r['wall_ns']) for r in who)/1e6)
        result[label] = part
        print(mode, label, 'CPU ms', *(round(part['cpu_ms'][n]['average'], 3) for n in NAMES),
              'Mcycles', *(round(part['megacycles'][n]['average'], 3) for n in NAMES))
    (OUT / (mode+'-summary.json')).write_bytes((json.dumps(result, indent=2)+'\n').encode())


if __name__ == '__main__':
    for key in ('warm', 'cold'):
        if (OUT / (key+'.json')).exists():
            analyze(key)
