from test import *
def goal(k):
    return list(range(1, k * k)) + [0]


def adjacent(k, p):
    r, c = divmod(p, k)
    return [i*k+j for i,j in ((r-1,c), (r+1,c), (r,c-1), (r,c+1)) if 0 <= i < k and 0 <= j < k]


def swap(s, i, j):
    t = list(s)
    t[i], t[j] = t[j], t[i]
    return tuple(t)


def reachable(k, b):
    # Relative to the goal, count transpositions by fixing positions, blank included.
    u = [(x-1) % (k*k) for x in b]
    r,c = divmod(b.index(0), k)
    parity = (r+c) % 2
    for i in range(len(u)):
        if u[i] != i:
            j = u.index(i)
            u[i],u[j] = u[j],u[i]
            parity ^= 1
    return parity == 0


def dijkstra3(s, target, w):
    # Two independent tentative distance maps, undirected positive-cost edges.
    ds = [{s:0}, {target:0}]
    qs = [[(0,s)], [(0,target)]]
    best = math.inf
    while qs[0][0][0] + qs[1][0][0] < best:
        side = int(qs[1][0][0] < qs[0][0][0])
        q, d, back = qs[side], ds[side], ds[1-side]
        cost, x = heapq.heappop(q)
        if cost != d[x]:
            continue
        z = x.index(0)
        for j in adjacent(3,z):
            y = swap(x,z,j)
            g = cost + w[x[j]]
            if g < d.get(y, math.inf):
                d[y] = g
                heapq.heappush(q, (g,y))
                if y in back:
                    best = min(best, g + back[y])
    return best


def reverse4(s, target, w, bound=None):
    # Plain A* from goal to input, recomputing the estimate on every relaxation.
    dst = [divmod(s.index(v),4) for v in range(16)]
    m = [[w[v]*(abs(i//4-r)+abs(i%4-c)) for v,(r,c) in enumerate(dst)] for i in range(16)]
    best = {target:0}
    q = [(0,0,target)]
    count = 0
    while q:
        _, neg, u = heapq.heappop(q)
        cost = -neg
        if cost != best[u]:
            continue
        if u == s:
            return cost
        count += 1
        if bound and count > bound:
            return None
        if count % 8192 == 0:
            gate("reverse")
        z = u.index(0)
        for j in adjacent(4,z):
            nc = cost + w[u[j]]
            v = swap(u,z,j)
            if nc < best.get(v, math.inf):
                best[v] = nc
                h = sum(m[i][t] for i,t in enumerate(v))
                heapq.heappush(q,(nc+h,-nc,v))
    raise AssertionError("disconnected")


def exact(k,b,w):
    assert k in (3,4) and sorted(b)==list(range(k*k)) and len(w)==k*k and w[0]==0 and min(w[1:])>=1
    if not reachable(k,b):
        return -1
    if b == goal(k):
        return 0
    return (dijkstra3 if k==3 else reverse4)(tuple(b),tuple(goal(k)),w)


def render(cases):
    lines = [str(len(cases))]
    for k,b,w in cases:
        lines.append(str(k))
        lines.extend(" ".join(map(str,b[i:i+k])) for i in range(0,k*k,k))
        lines.append(" ".join(map(str,w[1:])))
    return ("\n".join(lines)+"\n").encode()


def new_files():
    rand = random.Random(27122704)
    edges = []
    for k in (3,4):
        for i in range(k*k):
            b = goal(k)
            z = k*k-1
            while z != i:
                j = z - (k if z//k > i//k else 1)
                b[z], b[j] = b[j], b[z]
                z = j
            w = [0]+[1 if n%2 else 1000 for n in range(1,k*k)]
            edges.append([k,list(b),w])
            a,c = [j for j,x in enumerate(b) if x][:2]
            edges.append([k,list(swap(b,a,c)),w])
    hard = [8,6,7,2,5,4,3,0,1]
    for w in ([1]*8, [1,1,1,1,1,1,1,1000], [999,1,997,2,995,3,993,4], [1000]*8):
        edges.append([3,hard,[0]+w])
    # Same board in different places and at different scales, two widths interleaved.
    edges.extend([edges[0],edges[18],edges[-2],edges[1]])
    files = {"edge":edges}
    skipped = 0
    for k, n, size, steps in [(3,1,81,0),(4,2,8,38),(4,2,8,48)]:
        for part in range(n):
            batch = []
            while len(batch) < size:
                i = len(batch)
                gate("draw")
                b = goal(k)
                if k == 3:
                    rand.shuffle(b)
                    if not reachable(k,b):
                        a,c = [j for j,x in enumerate(b) if x][:2]
                        b[a],b[c] = b[c],b[a]
                else:
                    z, prev = k*k-1, -1
                    for _ in range(steps+i%4):
                        j = rand.choice([p for p in adjacent(k,z) if p != prev])
                        b[z],b[j] = b[j],b[z]
                        z,prev = j,z
                def draw():
                    if i%5<3:
                        return rand.randint(1,(9,20,100)[i%5])
                    if i%5==3:
                        return round(10**rand.uniform(0,3))
                    return rand.randint(50,500) if rand.random()<0.2 else rand.randint(1,5)
                w = [0]+[draw() for _ in range(k*k-1)]
                if k == 4 and any(reverse4(tuple(u),tuple(v),w,30000) is None
                                  for u,v in ((b,goal(4)),(goal(4),b))):
                    skipped += 1
                    continue
                batch.append([k,b,w])
            files[f"r{k}-{steps}-{part}"] = batch
    print("fresh draws above work bound",skipped,flush=True)
    return files


answers={}
for name,rows in new_files().items():
    if name=="edge": continue
    folder=BASE/("new_"+name)
    folder.mkdir(exist_ok=True)
    (folder/(name+".in")).write_bytes(render(rows))
    answers[folder.name]=[exact(*x) for x in rows if gate("exact")]
    print(name,len(rows),min(observations),flush=True)
emit("new.json",answers)
