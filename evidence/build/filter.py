exec(open('common.py').read())
s=P('C.py').read_text()
code=s[s.index('                columns = [raw'):s.index('                if m == 4:')]
setup=s[s.index('    patterns ='):s.index('    pairs_cache')]
exec('def filt(m,raw,occupied,cells):\n'+setup+'    bulk=m>=4 and len(raw)>280\n    if True:\n        if True:\n            if True:\n'+code+'    return bulk,list(zip(*columns))')
for m in (4,5):
 for size in (280-m,280,280+m):
  raw=bytes(49+(i//m+i%m)%8 for i in range(size))
  for occ in (0,1,1<<(8*m-8),1|(1<<(8*m-8)),(1<<128)-1):
   cells=[i*9 for i in range(m)]
   try:bulk,items=filt(m,raw,occ,cells)
   except ValueError as e:
    assert size>280 and occ==(1<<128)-1 and "range" in str(e)
    print("empty-domain precondition",m,size);continue
   assert bulk==(size>280)
   expected=[tuple(raw[i:i+m]) for i in range(0,size,m)]
   def ok(row):return not any((1<<(8*j+d-49)) & occ for j,d in enumerate(row))
   assert items==([r for r in expected if ok(r)] if bulk else expected)
   assert list(filter(ok,items))==list(filter(ok,expected))
print('30 threshold checks')

