"""Independently enumerate arithmetic tuples and solve by exact cover (Algorithm X)."""
from itertools import product
from math import prod
from collections import Counter, defaultdict
import json
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from review import WORK,NAMES,GROUPS,gate,pin,save,sha,DATA

def arithmetic(vals):
    yield "+",sum(vals)
    yield "*",prod(vals)
    if len(vals)==2:
        hi,lo=max(vals),min(vals)
        if hi!=lo:
            yield "-",hi-lo
        if hi%lo==0:
            yield "/",hi//lo

def enumerate_tuples():
    table=defaultdict(list)
    for n in range(3,9):
        gate()
        for m in range(2,6):
            for vals in product(range(1,n+1),repeat=m):
                for op,t in arithmetic(vals):
                    table[n,m,op,t].append(vals)
    for arm in "AB":
        tokens=(WORK/arm/"domains.txt").read_bytes().split()
        by_key=dict(zip(tokens[::2],tokens[1::2],strict=True))
        assert len(by_key)*2==len(tokens)==2*len(table)
        for (n,m,op,t),rows in table.items():
            raw=by_key[f"{n}{m}{op}{t}".encode()]
            assert len(raw)==len(rows)*m
            assert sorted(raw[i:i+m] for i in range(0,len(raw),m))==sorted(bytes(x+48 for x in v) for v in rows)
    return table

def prove(n,cages,grid,table):
    # Matrix columns: one choice per cage and one occurrence per digit per row/col.
    # Each tuple is its own row, including different tuples with the same coverage.
    count=n*n
    claims=[0]*(len(cages)+2*count)
    rows=[]
    fixed={(axis,line,v) for op,v,cells in cages if op=="=" for axis,line in enumerate(cells[0])}
    for i,(op,t,cells) in enumerate(cages):
        choices=[(t,)] if op=="=" else table[n,len(cells),op,t]
        for vals in choices:
            occ=[(axis,line,val) for (r,c),val in zip(cells,vals) for axis,line in enumerate((r,c))]
            if (op!="=" and not fixed.isdisjoint(occ)) or len(set(occ))!=len(occ):
                continue
            cols=[i]+[len(cages)+axis*count+line*n+val-1 for axis,line,val in occ]
            rownum=1<<len(rows)
            rows.append((cols,vals))
            for col in cols:
                claims[col] |= rownum
    found,moves=0,0
    def visit(live,cols,differs):
        nonlocal found,moves
        moves+=1
        if not cols:
            assert not differs,"second grid distinct from supplied reference"
            found+=1
            assert found<=1
            return
        best=1+len(rows)
        for j in cols:
            choices=live&claims[j]
            length=choices.bit_count()
            if not length:
                return
            if length<best:
                best=length
                pick=choices
                if best==1:
                    break
        while pick:
            token=pick&-pick
            pick ^= token
            chosen,vals=rows[token.bit_length()-1]
            next_live=live
            for col in chosen:
                next_live &= ~claims[col]
            cells=cages[chosen[0]][2]
            mismatch=any(grid[r*n+c]!=v for (r,c),v in zip(cells,vals))
            visit(next_live,cols.difference(chosen),differs or mismatch)
    visit((1<<len(rows))-1,set(range(len(claims))),False)
    assert found==1
    return moves

def file_check(name,table):
    data=(WORK/"inputs"/name/(name+".in")).read_bytes()
    raw=(WORK/"refs"/(name+".out")).read_bytes()
    assert b"\r" not in data and data.endswith(b"\n")
    lines=iter(data.decode("ascii").splitlines())
    answers=raw.decode("utf-8-sig").split()
    total=int(next(lines))
    assert 1<=total==len(answers)<=64
    profile=Counter()
    puzzles=[]
    for answer in answers:
        h=next(lines)
        n,k=map(int,h.split(" "))
        assert 3<=n<=8 and 1<=k<=n*n
        assert h==f"{n} {k}"
        assert len(answer)==n*n
        grid=tuple(map(int,answer))
        digits=set(range(1,n+1))
        assert all(set(grid[i*n:(i+1)*n])==digits and set(grid[i::n])==digits for i in range(n))
        profile[f"N{n}"]+=1
        cages=[]
        coord=[]
        for _ in range(k):
            line=next(lines)
            op,*nums=line.split(" ")
            t,m,*flat=map(int,nums)
            assert len(op)==1 and op in "=+-*/" and t>0 and len(flat)==2*m
            assert m==1 if op=="=" else m==2 if op in "-/" else 2<=m<=5
            assert all(0<=v<n for v in flat)
            cells=tuple(zip(flat[::2],flat[1::2]))
            coord.extend(cells)
            vals=tuple(grid[r*n+c] for r,c in cells)
            assert (vals==(t,)) if op=="=" else (op,t) in arithmetic(vals)
            assert line==" ".join(map(str,(op,t,m,*flat)))
            profile[op]+=1
            profile["cages"]+=1
            if len(set(vals))!=m:
                profile["repeated"]+=1
            if m==2 and sum(abs(a-b) for a,b in zip(*cells))>1:
                profile["nonadjacent"]+=1
                if all(a!=b for a,b in zip(*cells)):
                    profile["nonaligned"]+=1
            cages.append((op,t,cells))
        assert sorted(coord)==list(product(range(n),repeat=2))
        nodes=prove(n,cages,grid,table)
        key=repr((n,sorted((op,t,sorted(c)) for op,t,c in cages))).encode()
        puzzles.append([sha(key),nodes])
    assert next(lines,None) is None
    return dict(count=total,profile=profile,grids=puzzles,ref=sha(raw))

if __name__=="__main__":
    pin()
    table=enumerate_tuples()
    files={}
    for name in NAMES:
        gate()
        files[name]=file_check(name,table)
        print(name,files[name]["count"],max(nodes for _,nodes in files[name]["grids"]),flush=True)
    groups={}
    for group,names in GROUPS.items():
        profile=Counter()
        hashes=[]
        for name in names:
            profile.update(files[name]["profile"])
            hashes.extend(h for h,_ in files[name]["grids"])
        groups[group]=dict(profile=profile,occurrences=len(hashes),distinct=len(set(hashes)))
        print(group,groups[group])
    sources=json.loads((DATA/"sources.json").read_bytes())
    for name in NAMES:
        assert files[name]["ref"]==sources["files"][f"cases/{name}.out"]["sha256"]
    save("proof.json",dict(table_keys=len(table),tuples=sum(map(len,table.values())),groups=groups,files=files))
