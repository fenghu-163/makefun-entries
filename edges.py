from generate import *

def variants(rows):
    for _ in range(4):
        yield rows
        yield rows[::-1]
        rows = [''.join(x) for x in zip(*rows[::-1])]

def snake(n):
    rows = []
    for i in range(13):
        rows.append(list('.'*25))
        if i<12:
            rows.append(list('#'*24+'.' if i%2==0 else '.'+'#'*24))
    rows[0][0]='S'
    rows[2*(n//2)][24 if ((n+1)//2)%2 else 0]='G'
    return [''.join(row) for row in rows]

cases = []
for n in range(1,26):
    board=snake(n)
    assert oracle(board)[0]==n
    cases.append(board)
for p in sorted(Path('local').glob('*/examples/input/p*.in')):
    it=iter(p.read_text().splitlines())
    targets={29,30}
    for count in it:
        for _ in range(int(count)):
            h,w=map(int,next(it).split())
            board=[next(it) for _ in range(h)]
            if targets:
                n,_=oracle(board)
                if n in targets:
                    targets.remove(n)
                    cases.append(board)
    assert not targets
for s,g in ((0,84),(84,0),(0,6),(0,168)):
    cells=list('.'*169)
    cells[s],cells[g]='S','G'
    cases.append([''.join(cells[i:i+13]) for i in range(0,169,13)])
records=[]
for board in cases:
    for rows in variants(board):
        n=oracle(rows)[0]
        for item in (rows,[row.translate(str.maketrans('SG','GS')) for row in rows]):
            answer=oracle(item)[0]
            if item==rows:
                assert answer==oracle(board)[0]
            pair=encode(item),answer
            validate([pair],1)
            records.append(pair)
r=random.Random(6122701)
r.shuffle(records)
for groups in (4,17,len(records)):
    validate(records*2,groups*2)
print('single',len(records),'mixed',len(records)*6)
