"""Generate two isolated search experiments from the pinned Python source."""
from pathlib import Path


def variants(base):
    # First use the bound on single supports as soon as initial domains exist.
    start = base.index('    singles = 0')
    stop = base.index('    while domains:')
    eager = base[:start] + '''    forced = covered = taken
    shared = 0
    for _, _, must, can in domains:
        if forced & must:
            return False
        forced |= must
        shared |= covered & can
        covered |= can
    if covered != all_bits:
        return False
    singles = covered & ~shared & ~forced
''' + base[stop:]
    # For equal cardinality prefer the domain resolving the most unsettled bits.
    # Choose only at a fixed point. Propagation scans have no use for the pivot.
    start = base.index('                if len(masks) < shortest:')
    stop = base.index('                new.append',start)
    order = (base[:start] + base[stop:]).replace('        shortest = 100000\n','')
    order = order.replace('    index, choices, _, _ = new.pop(pivot)', '''    def rank(domain):
        _, masks, must, can = domain
        return len(masks), -(can ^ must).bit_count()

    pivot = min(new, key=rank)
    new.remove(pivot)
    index, choices, _, _ = pivot''')
    return {'eager':eager, 'order':order, 'direct':Path(__file__).with_name('direct.py').read_text()}
