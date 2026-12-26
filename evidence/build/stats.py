import csv,statistics,json
from pathlib import Path
e=Path('evidence/build')
rows=list(csv.reader((e/'cold.csv').open()))
for k in 'VABC_':
 a=[(int(r),n,float(w),float(c),int(cap)) for r,n,v,w,c,cap in rows if v==k]
 print(k,len(a),max((w/cap,n,w) for r,n,w,c,cap in a),max((w,n) for r,n,w,c,cap in a))
 for names in [['s'+str(i) for i in range(10)],['h'+str(i) for i in range(10)],['plane'],['p1-practice']]:
  print(names[0],[[round(sum(z[i] for z in a if z[0]==j and z[1] in names),4) for i in (2,3)] for j in range(2)])
