from oracle import *
from A.main import solve as a
from B.main import solve as b
from io import BytesIO
import random,json,itertools,collections

def encode(rows):
    return (f'{len(rows)} {len(rows[0])}\n'+'\n'.join(rows)+'\n').encode()

def validate(records,groups):
    data = bytearray()
    for i in range(groups):
        chunk = records[i*len(records)//groups:(i+1)*len(records)//groups]
        data.extend(f'{len(chunk)}\n'.encode())
        for board,n in chunk:
            data.extend(board)
    ref = [n for board,n in records]
    for solve in (a,b):
        got = solve(BytesIO(data))
        assert got==ref,next((i,records[i],x) for i,x in enumerate(got) if x!=ref[i])
    return data, ''.join(f'{n}\n' for n in ref).encode()

def small():
    for s,g in itertools.permutations(range(9),2):
        for walls in itertools.product('#.',repeat=7):
            it = iter(walls)
            chars = ''.join('S' if i==s else 'G' if i==g else next(it) for i in range(9))
            rows = [chars[i:i+3]+'#'*9 for i in (0,3,6)]+['#'*12]*9
            n,_ = oracle(rows)
            for j in range(4):
                yield encode(rows),n
                rows = [''.join(x) for x in zip(*rows[::-1])]

def draw(r,h,w):
    cells = bytearray(r.choices(b'.#',weights=(100-(p:=r.choice([0,12,20,28,35,50])),p),k=h*w))
    s,g = r.sample(range(h*w),2)
    cells[s],cells[g] = 83,71
    return [cells[i:i+w].decode() for i in range(0,h*w,w)]

if __name__=='__main__':
    cases = list(small())
    validate(cases,256)
    for item in cases[::4]:
        validate([item],1)
    print('small',len(cases),flush=True)
    for seed in range(6122701,6122704):
        r = random.Random(seed)
        pool = []
        for i in range(12000):
            h,w = r.choice([(12,25),(25,12),(r.randint(12,25),r.randint(12,25))] if i%3==0 else [(r.randint(12,25),r.randint(12,25))])
            rows = draw(r,h,w)
            pool.append((encode(rows),oracle(rows)[0]))
        validate(pool,100)
        print(seed,sorted(collections.Counter(n for _,n in pool).items()),flush=True)
        if seed==6122701:
            continue
        eligible = [x for x in pool if x[1]==-1 or 5<=x[1]<=30]
        for spec in json.loads(Path('evidence/kit-audit.json').read_text())['hidden_counts_from_RULES_only']:
            records = []
            cells = 0
            for i in range(spec['boards']):
                target = spec['cells']*(i+1)/spec['boards']-cells
                rec = min(r.choices(eligible,k=4), key=lambda x:abs(x[0].count(b'.')+x[0].count(b'#')+2-target))
                records.append(rec)
                cells += rec[0].count(b'.')+rec[0].count(b'#')+2
            assert abs(cells/spec['cells']-1)<.01
            data,ref = validate(records,spec['inputs'])
            base = Path('local')/f"{seed}-{spec['id']}"
            base.with_suffix('.in').write_bytes(data)
            base.with_suffix('.out').write_bytes(ref)
            print(base.name,len(records),cells,ref.count(b'-1'),hashlib.sha256(data).hexdigest(),flush=True)
