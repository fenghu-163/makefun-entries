import csv,statistics as stats,sys
rows=list(csv.DictReader(open(sys.argv[1])))
for seed in sorted({r['seed'] for r in rows if r['seed']!='0'}):
    print('seed',seed)
    def total(v,i,field='cpu_ms',case=''):
        return sum(float(r[field]) for r in rows if r['variant']==v and r['pair']==str(i) and r['seed']==seed and r['case'].startswith(case))
    print('warm ticks',[(total(v,0)-total('N',0))/15.625 for v in 'AB'])
    pairs=range(1,7)
    base=stats.median(total('N',i) for i in pairs)
    print('baseline',base)
    gains=[(total('A',i)-total('B',i))/(total('A',i)-base) for i in pairs]
    print('median gain',round(stats.median(gains)*100,2),'wins',sum(x>.03 for x in gains))
    for v in 'AB':
        sample=[r for r in rows if r['seed']==seed and r['variant']==v]
        print(v,'trim CPU',stats.mean(sorted(total(v,i)-base for i in pairs)[1:-1]),'max wall',max(float(r['wall_ms']) for r in sample),'peak KiB',max(int(r['peak_KiB']) for r in sample),'practice median wall',[round(stats.median(float(r['wall_ms']) for r in sample if r['case'].startswith(p)),2) for p in ('p1','p2')],'mock mean wall',round(stats.mean(float(r['wall_ms']) for r in sample if r['case'].startswith(seed) and r['pair']=='1'),2))
