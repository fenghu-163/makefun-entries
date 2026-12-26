import csv,json,statistics as st
from pathlib import Path
base=Path(__file__).parent
def read(name):
 return list(csv.DictReader((base/name).open()))
def report(name,pairs):
 a,b=map(st.mean,zip(*pairs))
 print(name,round(a,3),round(b,3),'A gain %',round(100*(1-a/b),3),'median %',round(st.median(100*(1-x/y) for x,y in pairs),3),'wins',sum(x<y for x,y in pairs))
w=read('warm.csv')
e=json.loads((base/'expected.json').read_bytes())
print(len(e),sum(map(len,e.values())),len(w))
for metric in ('cpu_ms','cycles'):
 for label in ['all','3','4']:
  def include(g):
   if label=='all':return True
   name=g.split('_',1)[1]
   return name!='edge' and not g.startswith('public') and ('3' if name in ['many3','shuffle3'] or name.startswith('r3') else '4')==label
  report(metric+label,[[sum(float(t[metric])/int(t['reps']) for t in w if t['who']==who and int(t['round'])==r and include(t['group'])) for who in 'AB'] for r in range(10)])
for file in ('cold.csv','new.csv'):
 if not (base/file).exists():continue
 c=read(file)
 assert len(c)==(24 if file=='cold.csv' else 5)*76
 print(file)
 print(len(c),min(int(t['available_mib']) for t in c+w))
 for metric in ['cpu_ms','cycles']:
  pairs=[]
  for block in range(1,5):
   def totals(who):
    return sorted(sum(float(t[metric]) for t in c if int(t['block'])==block and int(t['round'])==r and t['who']==who) for r in range(1,6))
   pairs.append([st.mean(totals(who)[1:-1])-st.median(totals('N')) for who in 'AB'])
  print(pairs)
  report('cold '+metric,pairs)
 for who in "AB":
  rows=[t for t in c if t['who']==who]
  q=[t for t in rows if t['block']=='0']
  print(who,'qualification wall',sum(float(t['wall_ms']) for t in q)/2,'max wall',max(float(t['wall_ms']) for t in rows),'peak',max(int(t['peak_ws_bytes']) for t in rows))
  for key in ['original','held','heavy']:
   print(key,sum(int(t['cycles']) for t in rows if key in t['file'] and t['block']!='0' and t['round']!='0'),sum(float(t['wall_ms']) for t in q if key in t['file'] and 'heavy' in t['file'])/2)
