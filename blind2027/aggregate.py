"""Recheck raw clocks and compute a sensitivity analysis across aligned pack rounds."""
import csv
import json
from math import hypot, sqrt
from pathlib import Path
from statistics import mean, median

here = Path(__file__).resolve().parent/'evidence'
summary = json.loads((here/'summary.json').read_bytes())
bots = ['V2','Lanes','Exchange','Balance']
rows = {}
for group in summary:
    with (here/f'cold-{group}.csv').open() as f:
        rows[group] = list(csv.DictReader(f))
    for row in rows[group]:
        assert int(row['wall_us']) < 1000*int(row['cap_ms'])
        assert int(row['cpu_us'])%15625==0

def aggregate(keys):
    records = [r for k in keys for r in rows[k]]
    def totals(bot, field):
        return [sum(int(r[field]) for r in records if r['bot']==bot and int(r['round'])==i)
                for i in range(1,7)]
    offset = round(median(totals('null','cpu_us')))
    output = {}
    for bot in bots:
        times = totals(bot,'cpu_us')
        middle = sorted(times)[1:-1]
        winsor = [middle[0],*middle,middle[-1]]
        d = sum((x-mean(winsor))**2 for x in winsor)/12
        radius = max(15625,round(2.353363*sqrt(d)))
        score = round(mean(middle)-offset)
        if len(keys)==1:
            assert summary[keys[0]][bot]['six_net_us']==[score,radius]
        if bot=='V2':
            base,spread = score,radius
        output[bot] = dict(raw_us=times,pooled_control_us=offset,net_us=score,radius_us=radius,
                           lead_over_V2_us=base-score,comparison_halfwidth_us=round(hypot(spread,radius)),
                           wall_us=round(mean(sorted(totals(bot,'wall_us'))[1:-1])),
                           cycles=round(mean(sorted(totals(bot,'cycles'))[1:-1])))
    return output

result = {group:aggregate([group]) for group in summary if group!='stress'}
for keys in ('sht','shtq'):
    result[keys] = aggregate(keys)
(here/'comparisons.json').write_text(json.dumps(result,indent=2)+'\n',newline='\n')
print('Checked cold records',sum(map(len,rows.values())))
print(result['shtq'])
