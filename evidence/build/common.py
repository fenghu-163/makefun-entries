exec(open('init.py').read().split("if __name__")[0])
gate()
V=runpy.run_path('verify.py')
globals().update({s:V[s] for s in 'check unpack pack oracle sample rng arithmetic'.split()})
def cases(root):
 return {p.stem:(p.read_bytes(),(p.parent.parent/'reference'/(p.stem+'.out')).read_bytes()) for p in sorted(P(root,'input').glob('*.in'))}
fixed=cases('kit/examples')|cases('extra')
syn=[i for i in fixed if i.startswith('synthetic')]
def validate(data,fn):
 stats={}
 for name,(b,ref) in data.items():
  ans=fn(b);assert ans==ref
  nodes=[]
  for (n,cs),line in zip(unpack(b),ans.decode().splitlines(),strict=True):
   check(n,cs,line)
   u,z=oracle(n,cs,line,20000);assert u==1
   nodes.append(z)
  stats[name]=[digest(b),digest(ref),len(nodes),max(nodes)]
 return stats
base=runpy.run_path('v2/main.py')['solve']
path=P('entry/main.py')
solve=V['solve']
def save(name,x):P(name+'.json').write_text(json.dumps(x,indent=1))
if sys.argv[1]=='freeze':
 old=json.load(open('repo/evidence/paired.json'))
 assert digest(path.read_bytes())==old['sources']['entry']
 s=validate(fixed,base)
 assert len(s)==17 and all(old['cases'][i]['input_hash']==v[0] for i,v in s.items())
 save('freeze',[sys.version,platform.platform(),os.getenv('PROCESSOR_IDENTIFIER'),8,digest(path.read_bytes()),s])
 print(sum(v[2] for v in s.values()))
