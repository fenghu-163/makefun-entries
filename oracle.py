from collections import deque
from pathlib import Path
import hashlib

def oracle(rows):
    h,w = len(rows),len(rows[0])
    start = next((i,row.index('S')) for i,row in enumerate(rows) if 'S' in row)
    queue = deque([(*start,'')])
    seen = {start}
    while queue:
        i,j,path = queue.popleft()
        for di,dj,d in ((1,0,'D'),(-1,0,'U'),(0,1,'R'),(0,-1,'L')):
            r,c = i,j
            while 0 <= r+di < h and 0 <= c+dj < w and rows[r+di][c+dj] != '#':
                r += di
                c += dj
                if rows[r][c]=='G':
                    return len(path)+1,path+d
            if (r,c) not in seen:
                seen.add((r,c))
                queue.append((r,c,path+d))
    return -1,''

def check(data,expected):
    rows = iter(data.decode().splitlines())
    answers = iter(expected.splitlines())
    count = 0
    for g,t in enumerate(rows,1):
        for k in range(int(t)):
            h,w = map(int,next(rows).split())
            board = [next(rows) for _ in range(h)]
            n,path = oracle(board)
            ref = next(answers)
            assert str(n).encode()==ref,(g,k+1,board,n,path,ref)
            count += 1
    assert next(answers,None) is None
    return count

if __name__=='__main__':
    for p in sorted(Path('local').glob('*/examples/input/*.in')):
        data = p.read_bytes()
        print(p.stem,check(data,(p.parents[1]/'reference'/p.with_suffix('.out').name).read_bytes()),hashlib.sha256(data).hexdigest())
