exec(open('common.py').read())
orig=P('v2/main.py').read_text()
loop=orig[orig.index('        new ='):orig.index('        if not changed')]
exec('def rescan(domains,taken,forced,all_bits,solution,singles,p):\n    if domains:\n'+loop+'''        assert new==domains and not changed and pivot==p and forced==unique
    return True
''')
def debug(tag):
 s=P(tag+'.py').read_text()
 if 'A' in tag:
  s=s.replace('    singles = 0','''    f=taken
    for _,_,must,_ in domains:
        assert not f & must
        f |= must
    assert f==forced
    singles = 0''')
 if 'B' in tag:
  s=s.replace('if unique == forced:', '''if unique == forced:
            assert not new or rescan(new,taken,forced,all_bits,solution[:],unique,pivot)''')
 if 'C' in tag:
  s=s.replace('            if len(valid)', '''            if bulk:
                counts[2]+=len(masks)
                assert all(not x & occupied for x in masks)
                assert valid==[x for x in masks if not x & occupied and x.bit_count()==width]
            if len(valid)''')
 s=s.replace('    for mask in choices:', '    counts[0]+=1\n    for mask in choices:\n        counts[1]+=1')
 ns=dict(__file__='entry/main.py',counts=counts,rescan=rescan)
 exec(s,ns)
 return ns['solve']
counts=[0]*3
for tag in sys.argv[1:]:
 fn=debug(tag);counts[:]=[0]*3
 for i in syn:assert fn(fixed[i][0])==fixed[i][1]
 print(tag,counts)
 assert counts[:2]==[42,73]
 for b,r in fixed.values():assert fn(b)==r
