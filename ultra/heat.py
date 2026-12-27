"""Two balanced, single-core local timing blocks, with anonymous tags."""
import csv
import json
import random
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import trial as t
from trial import OUT, CASES, W, digest, gate, save
import measure

FIELDS = 'block round slot tag case cpu_ns wall_ns cycles peak_bytes kernel_ns free_mib after_mib'.split()


def order(block, rnd):
    labels = list("JKLM" + ('N' if rnd >= 0 else ''))
    pair = (rnd-1)//2
    random.Random(916270+pair).shuffle(labels)
    names = list(CASES)
    random.Random(41701+pair).shuffle(names)
    if block == 2:
        names.reverse()
    for name in names:
        start = list(CASES).index(name) % len(labels)
        tags = labels[start:]+labels[:start]
        if (block == 2) ^ (rnd%2 == 0):
            tags.reverse()
        for slot, tag in enumerate(tags):
            yield slot, tag, name


def stage_labels(mapping, hashes):
    # M is both a solver and a blinded label. Snapshot before writing labels.
    sources = {t:(W / t / 'main.py').read_bytes() for t in mapping.values()}
    for tag, origin in mapping.items():
        folder = W / tag
        folder.mkdir(exist_ok=True)
        (folder / 'main.py').write_bytes(sources[origin])
        assert [folder/'main.py'] == list(folder.iterdir())
        assert digest((folder / 'main.py').read_bytes()) == hashes[origin]['sha256']


def heat():
    gate('before heat')
    hashes = t.stage()
    for report in ('exact','public'):
        assert json.loads((OUT/(report+'.json')).read_bytes())['programs'] == hashes
    for name, row in CASES.items():
        p = W / 'input' / name / (name+'.in')
        assert [p] == list(p.parent.iterdir())
        assert digest(p.read_bytes()) == row['sha']
    key = W / 'key.json'
    result = OUT / 'heat.csv'
    if not result.exists():
        shuffled = list('BPMR')
        random.SystemRandom().shuffle(shuffled)
        mapping = dict(zip('JKLM',shuffled))
        key.write_text(json.dumps(mapping), encoding='utf8')
    mapping = json.loads(key.read_bytes())
    assert sorted(mapping.values()) == sorted('BPMR')
    stage_labels(mapping, hashes)
    # A resumed run continues at the next unpublished row, never drops a result.
    done = []
    if result.exists():
        with result.open(encoding='utf8', newline='') as f:
            done = list(csv.DictReader(f))
    epoch = str(time.time_ns())
    count = 0
    with result.open('a', encoding='utf8', newline='') as f:
        writer = csv.writer(f, lineterminator='\n')
        if not done:
            writer.writerow(FIELDS)
        for block in (1,2):
            for rnd in range(-2,9):
                gate('block %d round %d' % (block,rnd))
                for slot, tag, name in order(block, rnd):
                    idx = [block,rnd,slot,tag,name]
                    count += 1
                    if count <= len(done):
                        assert [done[count-1][k] for k in FIELDS[:5]] == list(map(str,idx))
                        continue
                    expected = CASES[name]['expected'].encode()
                    free = gate()
                    raw = measure.cold(tag,name,expected,f'{epoch}-{block}-{rnd}')
                    writer.writerow([*idx, *raw, free, t.sample()])
                    f.flush()
                    assert raw[1] <= 1_500_000_000 and raw[3] < 1024*1024**2
    assert len(CASES)*2*(2*4 + 9*5) == count
    save('key',mapping)
    gate('after heat')


if __name__ == '__main__':
    heat()
