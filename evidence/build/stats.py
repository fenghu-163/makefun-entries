import json,sys
from pathlib import Path
from statistics import median,mean
def stats(file):
 rows=json.loads(Path(file).read_text())
 def total(i,r,j):return sum(x[j] for x in rows if x[0]==r and x[2]==i)
 print(file)
 for i in range(3):
  v=[x for x in rows if x[2]==i]
  print(i,'qual',mean(total(i,r,3) for r in (-2,-1)),'peak',max(x[5] for x in v),'worst',max(v,key=lambda x:x[3]),'cpu',[total(i,r,4) for r in range(9)])
 for n in (5,8):
  def vals(i,j):return [total(i,r,j) for r in range(1,n+1)]
  def net(i,j):return [x-median(vals(2,j)) for x in vals(i,j)]
  def score(i):return mean(sorted(net(i,4))[1:-1])
  print(n,'net us',[round(score(i)*1000) for i in range(2)],'diff ms',score(0)-score(1),'wall/cpu',[median(a/b for a,b in zip([x+median(vals(2,4)) for x in net(i,3)],vals(i,4))) for i in range(2)],'wall median',[median(vals(i,3)) for i in range(2)])
for f in sys.argv[1:]:stats(f)
