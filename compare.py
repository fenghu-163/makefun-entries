"""Slot-limited replay. Reuse only previously verified, matching records."""
from bench import (LOG, PUBLIC, digest, gate, grade, json, memory, record, save,
                   screen, source, tests, verify_sources)
from timing import cold, warm
from random import Random

gate('compare')
verify_sources()
names = ['Balance', 'Exchange', 'Lanes', 'V']
for name in ['V', 'Balance', 'Exchange', 'Lanes']:
    path = LOG/(name+'-grade.json')
    if not path.exists():
        grade(name)
    e = json.loads(path.read_bytes())
    assert e['sha256'] == digest(source(name)) and e['valid'] and e['l1']['reproduced']
    assert e['performance']['scores'] == dict(score=100, passed=1, tests_total=2, tests_passed=2)

suite = tests()
Random(271814).shuffle(names)
codes = {chr(65+i):n for i,n in enumerate(names)}
groups = {'public': PUBLIC}
if not (LOG/'cold-public.json').exists():
    cold(codes, suite, groups, 'public')
if not (LOG/'warm-public.json').exists():
    warm(codes, suite, groups, 'public')
save(LOG/'key-public.json', codes)
for name in names:
    if not (LOG/(name+'-screen.json')).exists():
        gate('locked-'+name)
        screen(name, suite)
record('end-compare', memory())
