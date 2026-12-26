import timing as t
import csv,sys,statistics
v=sys.argv[1]
assert v in ('A','B')
t.seed=6122703
files=t.public[2:]+sorted(t.local.glob(f'{t.seed}-*.in'))
assert len(files)==12
with open('confirm.csv','w',newline='') as t.f:
    t.writer=csv.writer(t.f)
    t.writer.writerow(['seed','pair','variant','case','cpu_ms','wall_ms','peak_KiB'])
    for t.i in range(6):
        for variant in v+'N':
            for path in files*2:
                t.run(variant,path)
rows=list(csv.DictReader(open('confirm.csv')))
def sums(name):
    return [sum(float(r['cpu_ms']) for r in rows if r['variant']==name and r['pair']==str(i))/2 for i in range(1,6)]
n=statistics.median(sums('N'))
print('empty',n,'trimmed net',statistics.mean(sorted(sums(v))[1:-1])-n,'max wall',max(float(r['wall_ms']) for r in rows if r['variant']==v))
