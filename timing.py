"""Fixed public and synthetic CPU comparisons, run after bench.py grade."""
from bench import (LOG, TMP, PUBLIC, C, K, bot, digest, gate, json, load,
                   memory, os, record, save, source, sp, sys, tests,
                   time, verify_sources)
import random
import statistics
from statistics import median


def samples(xs):
    return statistics.mean(sorted(xs)[1:-1])


def process(path, data, output, case, paths, expected):
    inp, out = paths
    obj = out/(case+'.out')
    obj.write_bytes(b'pending')
    env = dict(os.environ, MAKEFUN_INPUT_DIR=str(inp), MAKEFUN_OUTPUT_DIR=str(out),
               MAKEFUN_BOT_DIR=str(path.parent))
    ram = gate('cold', False)
    begin = time.perf_counter_ns()
    p = sp.Popen([sys.executable, '-P', '-s', path], cwd=TMP, env=env,
                 stdin=sp.DEVNULL, stdout=sp.PIPE, stderr=sp.PIPE)
    streams = p.communicate(timeout=10)
    wall = (time.perf_counter_ns()-begin)/1000
    h = C.c_void_p(int(p._handle))
    times = [C.c_ulonglong() for i in range(4)]
    assert K.GetProcessTimes(h, *(C.byref(x) for x in times))
    cpu = (times[2].value + times[3].value)/10
    cycles = C.c_ulonglong()
    assert K.QueryProcessCycleTime(h, C.byref(cycles))
    assert not p.returncode and streams == (b'', b''), streams
    assert obj.read_bytes() == (output if expected else b'pending')
    assert (inp/(case+'.in')).read_bytes() == data
    return dict(wall_us=round(wall,2), cpu_us=cpu, cycles=cycles.value, ramMiB=ram)


def cold(codes, suite, groups, tag):
    blank = TMP/'blank.py'
    blank.write_bytes(b'')
    paths = {k:bot(n)/'main.py' for k,n in codes.items()}
    paths['_'] = blank
    keys = list(paths)
    output = TMP/('cold-'+tag)
    output.mkdir(exist_ok=True)
    tape = []
    for case in sum(groups.values(), []):
        inp = output/case/'in'
        out = output/case/'out'
        for p in [inp,out]:
            p.mkdir(exist_ok=True, parents=True)
        (inp/(case+'.in')).write_bytes(suite[case][0])
        assert len(list(inp.iterdir())) == 1
    for r in range(6):
        gate('cold-round-'+str(r))
        for i,case in enumerate(sum(groups.values(), [])):
            data, answer, n = suite[case]
            folders = output/case/'in', output/case/'out'
            offset = (r+i)%len(keys)
            order = keys[offset:]+keys[:offset]
            if r%2:
                order.reverse()
            for code in order:
                row = process(paths[code], data, answer, case, folders, code!='_')
                row.update(r=r, case=case, code=code, cap_us={16:1900000,15:1000000}.get(n,800000))
                tape.append(row)
        save(TMP/('partial-'+tag+'.json'), tape)
    results = {}
    for group, names in groups.items():
        rows = [row for row in tape if row['case'] in names and row['r']>0]
        for field in ['cpu_us','cycles','wall_us']:
            rounds = {k:[sum(a[field] for a in rows if a['r']==r and a['code']==k)
                         for r in range(1,6)] for k in keys}
            null = median(rounds['_'])
            res = dict(totals=rounds, null=null,
                       net={k:round(samples(rounds[k])-null,3) for k in codes})
            results.setdefault(group, {})[field] = res
            print(group,field,res['net'],flush=True)
    results['worst_wall_us'] = {k:max(x['wall_us'] for x in tape if x['code']==k) for k in codes}
    results['overruns'] = [x for x in tape if x['wall_us']>x['cap_us']]
    results['process_count'] = len(tape)
    results['min_start_mib'] = min(x['ramMiB'] for x in tape)
    print('overruns', len(results['overruns']), 'worst', results['worst_wall_us'],flush=True)
    save(LOG/('cold-'+tag+'.json'), results)
    with (LOG/('cold-'+tag+'.csv')).open('w', newline='') as f:
        import csv
        writer = csv.DictWriter(f, fieldnames=tape[0].keys())
        writer.writeheader()
        writer.writerows(tape)


def warm(codes, suite, groups, tag):
    methods = {k:load(source(n))['solve'] for k,n in codes.items()}
    results = {}
    for group,names in groups.items():
        data = [suite[case][:2] for case in names]
        def measure(k, count):
            f = methods[k]
            gate('warm-'+group, False)
            t = time.perf_counter_ns()
            u = time.process_time_ns()
            for _ in range(count):
                for raw, answer in data:
                    assert f(raw) == answer
            return [(time.process_time_ns()-u)/1000/count, (time.perf_counter_ns()-t)/1000/count]
        pilot = max(measure(k, 2)[1] for k in methods)
        count = max(1, round(375000/pilot))
        records = []
        for i in range(7):
            keys = list(methods)
            off = i%len(keys)
            records.append({k:measure(k,count) for k in keys[off:]+keys[:off]})
        values = {k:[round(median(row[k][i] for row in records),3) for i in range(2)] for k in codes}
        print(group,'median CPU/wall us', values, flush=True)
        results[group] = dict(reps=count, medians=values, paired_us=records)
        save(LOG/('warm-'+tag+'.json'), results)


if __name__ == '__main__':
    mode, tag, *names = sys.argv[1:]
    gate(mode)
    verify_sources()
    suite = tests()
    names.sort()
    random.Random(271814).shuffle(names)
    codes = {chr(65+i):n for i,n in enumerate(names)}
    for n in names:
        assert json.loads((LOG/(n+'-grade.json')).read_bytes())['sha256'] == digest(source(n))
    groups = {'public': PUBLIC}
    if tag != 'public':
        groups.update({k:[k+str(i) for i in range(10)] for k in 'sht'})
    if mode=='warm':
        warm(codes,suite,groups,tag)
    elif mode=='cold':
        cold(codes,suite,groups,tag)
    else:
        raise ValueError(mode)
    record('end-'+mode, memory())
    save(LOG/('key-'+tag+'.json'),codes)
