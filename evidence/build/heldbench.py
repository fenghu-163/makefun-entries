from warm import *
m=globals()[sys.argv[1]]
gate('heldbench'+m.__name__)
d=data('held')
rows=[]
for j in range(7):
 row={}
 for p in ([V,m] if j%2==0 else [m,V]):
  row[p.__name__]={k:run(p,{k:v},1) for k,v in d.items()}
 if j:rows.append(row)
Path('hold'+m.__name__+'.json').write_text(json.dumps(rows))
for group in ['all','381','299','897','51','173','3','mixed','ships','gun','acorn','near380','near300','near50','near170','near3']:
 def total(p,r):return sum(v[1] for k,v in r[p.__name__].items() if group=='all' or k.endswith(('soup' if group.isdigit() else '')+group))
 print(group,[round(total(m,r)/total(V,r)-1,4) for r in rows],median(total(m,r)/total(V,r)-1 for r in rows))
