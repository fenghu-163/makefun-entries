exec(open('common.py').read())
def write(folder,name,rows):
 for d in ('input','reference'):P(folder,d).mkdir(exist_ok=True,parents=True)
 P(folder,'input',name+'.in').write_bytes(pack([(n,cs) for n,cs,line in rows]))
 P(folder,'reference',name+'.out').write_text(''.join(line+'\n' for n,cs,line in rows),newline='\n')
b,r=fixed['ex2-edges']
edges=[(n,cs,line) for (n,cs),line in zip(unpack(b),r.decode().split())][:8]
for i,row in enumerate(edges):write('edge','single'+str(i),[row])
def trans(n,cs,line):
 f=lambda i:i%n*n+i//n
 return n,[(op,t,[f(i) for i in cells[::-1]]) for op,t,cells in cs[::-1]],''.join(line[f(i)] for i in range(n*n))
write('edge','transpose',[trans(*edges[i]) for i in [0,1,3,2,4,5,7,6]*8])
rows=[(3,[('+',7,[0,1,2,5]),('*',18,[4,3,6]),('/',2,[7,8])],'123231312'),(3,[('-',1,[0,1]),('+',12,[2,5,4,3,6]),('=',1,[7]),('=',2,[8])],'123231312'),(4,[('*',6,[0,1,2]),('+',9,[3,7,6]),('=',3,[5]),('*',24,[4,8,9]),('*',2,[10,11]),('*',24,[15,14,13,12])],'1234234134124123')]
it=iter(P('v2/domains.txt').read_text().split());table=dict(zip(it,it))
for key in ['85*2880','32/1','32-2','54+10','84*72','65*324','45*36','85+23']:
 n,m=map(int,key[:2]);line=''.join(str((i//n+i%n)%n+1) for i in range(n*n))
 cells=[]
 for digit in ('34568' if key=='85*2880' else table[key][:m]):
  cells.append(next(i for i,d in enumerate(line) if d==digit and i not in cells))
 rows.append((n,[(key[2],int(key[3:]),cells)]+[('=',int(x),[i]) for i,x in enumerate(line) if i not in cells],line))
write('edge','special',rows)
assert arithmetic('/',[7,2])!=3
try:check(3,[('=',1,[i]) for i in range(9)],'111111111')
except AssertionError:pass
else:raise AssertionError
save('edges',validate(cases('edge'),base))
rng.seed(20261228)
src=P('v2/main.py').read_text().replace('    for mask in choices:', '    for mask in choices:\n        counts[0]+=1').replace('            solution[index] = mask','            counts[1]+=1\n            solution[index] = mask')
counts=[0,0];ns=dict(__file__='v2/main.py',counts=counts);exec(src,ns)
for profile in ['pairs','large','loose']:
 pool=[];reject={};branches=0
 for j in range(5000):
  if j%50==0:gate()
  n=8 if profile=='pairs' else 6 if profile=='loose' else rng.randint(4,8)
  cs,line=sample(n,profile)
  if profile=='loose' and sum(op=='=' for op,t,g in cs)>2:reason='givens'
  else:
   u,z=oracle(n,cs,line,20000)
   if u==1:
    counts[:]=[0,0]
    assert ns['solve'](pack([(n,cs)]))==(line+'\n').encode()
    pool.append((counts[0]>0,counts[0]-counts[1],z,j,(n,cs,line)))
    branches+=int(counts[0]>0)
    if (branches if profile=='loose' else len(pool))>=64:break
    continue
   reason=str(u)
  reject[reason]=reject.get(reason,0)+1
 if profile=='loose':pool.sort(reverse=True)
 write('hold',profile,[x[-1] for x in pool[:64]])
 print(profile,j+1,reject,len(pool),branches,flush=True)
 save(profile+'selection',[j+1,reject,len(pool),branches,[x[:-1] for x in pool[:64]]])
save('held',validate(cases('hold'),base))
