from pathlib import Path
import hashlib,subprocess,difflib
for n,d in [('main.py','V.py'),('verify.py','verify.py')]:
 b=subprocess.check_output(['git','-C','entry','show','HEAD:'+n])
 print(hashlib.sha256(b).hexdigest())
 Path(d).write_bytes(b)
v=Path('V.py').read_text()
def a(s):
 return s[:s.index('        candidate =')] + '''        # Odd parity in exactly one nonempty pair means one high bit.
        one = ((c | d) ^ (carry | double)) & (c ^ d ^ carry ^ double)
        x = one & ((side ^ ab) | x) & mask
''' + s[s.index('    return x\n'):]
def b(s):
 return s[:s.index('        # 8 and')] + '''        # Only totals 3 and 4 have both low bits opposite bit two.
        valid = (ones ^ fours) & (twos ^ fours) & mask
        lo, hi = (lo | ones) & valid, (hi | ones) & valid
''' + s[s.index('        g -= 1'):]
c=v.replace('        shift =','        total = h * stride\n        rows |= 1 << total\n        shift =').replace('        left, right = x << 1, x >> 1','        # Duplicate row zero so downward reads include the seam.\n        z = x | ((x & unit) << total) if wrap else x\n        left, right = z << 1, z >> 1').replace('left |= (x','left |= (z').replace('right |= (x','right |= (z').replace('low = side ^ x','low = side ^ z').replace('(side & x)','(side & z)').replace('            a |= (low & unit) << shift\n','').replace('            c |= (high & unit) << shift\n','')
for n,s in [('A',a(v)),('B',b(v)),('C',c),('AB',b(a(v)))]:
 Path(n+'.py').write_bytes(s.encode())
 Path(n+'.diff').write_bytes(''.join(difflib.unified_diff(v.splitlines(True),s.splitlines(True),'V',n)).encode())
