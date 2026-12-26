exec(open('common.py').read())
from statistics import median,mean
def read(name):return json.load(open(name+'.json'))
def stats(tag,j):
 t,end,r,rows=read(tag+'cold'+str(j))
 result=[]
 for n in (5,6):
  rounds=rows[1:n+1]
  cp,wa=[[[sum(x[m] for x in row[str(i)])/r for row in rounds] for i in range(3)] for m in (1,0)]
  ctrl=median(cp[2])
  g=median(w-u for w,u in zip(wa[2],cp[2]))
  net=[mean(sorted(x)[1:-1])-ctrl for x in cp[:2]]
  shift=max(0,-min(net))
  result.append(dict(control=ctrl,g=g,net=net,shifted=[x+shift for x in net],delta=net[0]-net[1],ratio=[median((w-g)/u for w,u in zip(wa[i],cp[i]) if u) for i in range(2)],maxwall=[max(x[0] for row in rows for x in row[str(i)]) for i in range(2)]))
 return result
tag='BN'
for a in ['A','B','BN','C','ABC']:
 x=read(a);print(a,len(P(a+'.py').read_bytes()),len(P(a+'.py').read_text().splitlines()),[median([v[str(i)][0] for v in x[5]]) for i in range(2)],list(map(median,x[-1])))
blocks=[stats(tag,j) for j in range(10) if P(tag+'cold'+str(j)+'.json').exists()]
save('stats',blocks)
for n in range(2):
 d=[x[n]['delta'] for x in blocks[:9]]
 print(n,d,sum(x>0 for x in d),median(d),[median(x[n]['net'][i] for x in blocks[:9]) for i in range(2)])
if len(blocks)>9:print('sensitivity',blocks[-1])
if P('BNall.json').exists():
 q=read('BNq')
 print('Q',[mean(sum(x[0] for x in row[str(i)]) for row in q) for i in range(2)])
 a=read('BNall')
 print('max',[max(v[i][0] for row in a for v in row.values()) for i in range(2)])
 for group in [['pairs','large','loose']]+[[j] for j in fixed if j.endswith('-0')]:
  print(group,[[median(sum(row[j][i][m] for j in group) for row in a) for i in range(2)] for m in (1,0)])
for tag in ('A','B','C','ABC'):
 print('screen',tag,[round(z['delta'],4) for z in stats(tag,0)])
