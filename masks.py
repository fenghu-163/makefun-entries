"""Check every nonempty and empty seed subset on short lines."""
from B.main import axis_masks,reach
from itertools import product

for step in (1,13,26):
    for line in product(range(3),repeat=8):
        # 0 wall, 1 ice, 2 seed on ice
        ice=sum(1<<(i*step) for i,x in enumerate(line) if x)
        seed=sum(1<<(i*step) for i,x in enumerate(line) if x==2)
        ends,levels=axis_masks(ice,step)
        expected=boundary=0
        i=0
        while i<len(line):
            if not line[i]:
                i+=1
                continue
            j=i+1
            while j<len(line) and line[j]:
                j+=1
            if j-i>1:
                boundary|=(1<<(i*step))|(1<<((j-1)*step))
            if 2 in line[i:j]:
                expected|=sum(1<<(k*step) for k in range(i,j))
            i=j
        assert ends==boundary and reach(seed,levels)==expected
print('axis checks',3*3**8)
