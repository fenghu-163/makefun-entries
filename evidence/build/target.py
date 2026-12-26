from common import *
r=Random(371227)
bs=[]
def grid(h,w,s,g,free):
 b=[bytearray(b'#'*w) for _ in range(h)]
 for y,x in free:b[y][x]=46
 b[s[0]][s[1]]=83;b[g[0]][g[1]]=71
 return list(map(bytes,b))
bs.extend([grid(3,3,(0,0),g,[]) for g in [(1,1),(1,2),(2,2)]])
bs.append(grid(32,40,(0,39),(2,1),[]))
for a,c in MOVES:bs.append(grid(33,41,(15,20),(15+a,20+c),[]))
for h,w in [(13,75),(17,56),(17,57),(3,100),(100,3),(100,100)]:
 for kind in ['isolated','cut','gap']:
  if h>=5:bs.append(sample(r,h,w,0,kind))
 bs.append(sample(r,h,w,.33))
b=list(map(bytearray,sample(r,100,100,0,'isolated')))
b[1][2]=b[2][1]=35
bs.append(list(map(bytes,b)))
for h,w,n in [(19,56,559),(20,48,339)]:
 for v in range(n-1,n+2):
  cells=[(i,j) for i in range(h) for j in range(w)]
  bs.append(grid(h,w,cells[0],cells[-1],[(1,2),(h-2,w-3)]+r.sample([p for p in cells[1:-1] if p not in [(1,2),(h-2,w-3)]],v-4)))
for mode in range(4):bs.append(corridor(100,100,mode))
cycle=[(0,0),(1,2),(3,3),(2,1)]
bs.extend([grid(40,40,cycle[0],cycle[2],cycle),grid(40,40,(10,10),(11,12),cycle),grid(40,40,cycle[0],(11,12),cycle+[(10,10)])])
# Disjoint 4-cycles, paths and complete 3x4 knight graphs (12 vertices,14 edges).
for n in [8,9,10,11,12]:
 cells=[]
 for i in range(10):
  cells.extend([(5*i+y,x) for y,x in cycle])
 for i in range(n):cells.extend([(i*5+y,10+x) for y in range(3) for x in range(4)])
 bs.append(grid(70,40,(0,0),(5,0),cells))
for w in (9,10,11,12,13):
 bs.append(grid(40,40,(0,2),(2,3),snake(5,w+4)))
for n in (1,2,3):
 cells=[(5*i+y,x) for i in range(n) for y,x in cycle]
 bs.append(grid(40,40,(0,0),(20,10),cells+[(20,10),(21,12)]))
 bs.append(grid(40,40,(0,0),(20,10),cells+[(20+y,10+x) for y in range(3) for x in range(4)]))
bs.append(grid(40,40,(0,39),(2,0),[]))
for i in range(0,len(bs),10):
 group=[]
 for b in bs[i:i+10]:
  group.extend([b,[x[::-1] for x in b[::-1]],list(map(bytes,zip(*b))),[x.translate(bytes.maketrans(b'SG',b'GS')) for x in b]])
 save('target'+str(i),group)
save('single',[bs[0]])
for tag in sys.argv[1:]:
 code=(D/(tag+'.py')).read_text()
 ns={'__name__':'probe'}
 exec(compile(code,'probe','exec'),ns)
 seen=Counter()
 def trace(f,e,arg):
  if f.f_code.co_filename=='probe' and e=='line':seen[f.f_lineno]+=1
  return trace
 for file in D.glob('target*.in'):
  x=file.read_bytes()
  sys.settrace(trace)
  y=ns['solve'](x).encode()
  sys.settrace(None)
  assert y==file.with_suffix('.out').read_bytes()
  for b in parse(x):
   w=len(b[0]);p=(w+2)|1;z=(b'#'*(p-w)).join(b)
   for prune in [True,False]:
    assert ns['corridor'](z,p,z.index(83),z.index(71),prune)==oracle(b)
 print(tag,len(bs)*4,sorted(seen.items()))
