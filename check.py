"""Host-side audit only. Read immutable Git blobs, recompute costs and check both solves."""
from collections import deque
import ctypes as ct
from hashlib import sha256
from heapq import heappop, heappush
import json
import os
from pathlib import Path
import subprocess
import sys
import time

HERE = Path(__file__).resolve().parent
WORK = HERE / "work"
OUT = HERE / "evidence"
BUILD = "885cc3005deac8377cbc0ade4d32cf097a5e1bcf"
PRIOR = "cc5492ac51fe69b6ef7da91e6ba5af22919f2985"
SRC = {"A": "43c08a20bc75a2a90d4f34c185ddee63d459f66f",
       "B": "ca94d5e9dfb47aa0100936d4b90f12ff725023b4",
       "N": "2ae28399f5fda2dfb1b04405f4a3b4895f5fac1e"}
K = ct.WinDLL("kernel32", use_last_error=True)
SELF = ct.c_void_p(-1)
mask, system = ct.c_size_t(), ct.c_size_t()
assert sys.version_info[:2] == (3, 13) and sys.maxsize > 2**32 and __debug__
assert K.GetProcessAffinityMask(SELF, ct.byref(mask), ct.byref(system))
CORE = (1 << 6) if mask.value & (1 << 6) else mask.value & -mask.value
assert K.SetProcessAffinityMask(SELF, ct.c_size_t(CORE))
low = 10**9


def gate():
    global low
    mem = (ct.c_uint64 * 8)(64)
    while True:
        assert K.GlobalMemoryStatusEx(ct.byref(mem))
        mib = mem[2] >> 20
        low = min(low, mib)
        if mib >= 1536:
            return mib
        print("Waiting for memory", mib, flush=True)
        time.sleep(10)


def save(name, data):
    (OUT / name).write_bytes((json.dumps(data, indent=2) + "\n").encode())


def objects(repo, names):
    # Avoid relying on checked-out files, Windows newline translation or metadata.
    raw = subprocess.check_output(["git", "-C", repo, "cat-file", "--batch"],
                                  input="".join(s + "\n" for s in names).encode())
    for name in names:
        header, raw = raw.split(b"\n", 1)
        obj, kind, length = header.decode().split()
        assert kind == "blob", name
        size = int(length)
        yield obj, raw[:size]
        assert raw[size] == 10
        raw = raw[size + 1:]
    assert not raw


def cases(blob):
    lines = iter(blob.splitlines())
    data = []
    for _ in range(int(next(lines))):
        n = int(next(lines))
        assert n in (3, 4)
        board = []
        for _ in range(n):
            row = list(map(int, next(lines).split()))
            assert len(row) == n
            board.extend(row)
        weights = [0, *map(int, next(lines).split())]
        assert sorted(board) == list(range(n*n))
        assert len(weights) == n*n and min(weights[1:]) > 0
        data.append((n, board, weights))
    assert next(lines, None) is None
    return data


def filename(key):
    return key.split("_", 1)[1] + ".in"


def answers(values):
    return b"".join(b"%d\n" % x for x in values)


def prepare(source, previous, kit):
    gate()
    OUT.mkdir(exist_ok=True)
    WORK.mkdir(exist_ok=True)
    (WORK / "output").mkdir(exist_ok=True)
    index = {line.split("\t")[1]: line.split()[2] for line in subprocess.check_output(
        ["git", "-C", source, "ls-tree", "-r", BUILD, "blind"]).decode().splitlines()}
    names = [f"blind/{v}/main.py" for v in SRC] + ["blind/expected.json", "blind/new.json"]
    names += sorted(k for k in index if k.endswith(".in"))
    content = {}
    for key, (obj, blob) in zip(names, objects(source, [BUILD+":"+k for k in names]), strict=True):
        assert index[key] == obj
        content[key] = blob
        path = WORK / key.removeprefix("blind/")
        path.parent.mkdir(exist_ok=True)
        path.write_bytes(blob)
    for who, oid in SRC.items():
        assert index[f"blind/{who}/main.py"] == oid
    assert content["blind/N/main.py"].strip() == b"pass"
    (prior, _), = objects(previous, [PRIOR+":evidence/expected.json"])
    (base, _), (current, _) = objects(source, [
        "42b8214875cdc216fa8b87c55a76cf211d94de9f:evidence/blind/B.py", BUILD+":main.py"])
    assert prior == index["blind/expected.json"] and base == current == SRC["B"]
    packs = [json.loads(content["blind/"+s+".json"]) for s in ("expected", "new")]
    assert [sum(map(len, data.values())) for data in packs] == [628, 113]
    expected = packs[0] | packs[1]
    assert {f"blind/{k}/{filename(k)}" for k in expected} == set(names[5:])
    assert len(names[5:]) == 29
    public = [k for k in expected if k.startswith("public_")]
    assert len(public) == 2
    for key in public:
        name = filename(key)
        assert (kit/"examples"/"input"/name).read_bytes() == (WORK/key/name).read_bytes()
        assert (kit/"examples"/"reference"/(name[:-3]+".out")).read_bytes() == answers(expected[key])
    save("blobs.json", {k: index[k] for k in names})
    return expected


def load_solvers():
    solvers = {}
    for who in "AB":
        ns = {"__name__": "offline"}
        exec(compile((WORK/who/"main.py").read_bytes(), "main.py", "exec"), ns)
        solvers[who] = ns["solve"]
    return solvers


def moves(n, board):
    z = board.index(0)
    row, col = divmod(z, n)
    for r, c in ((row, col-1), (row, col+1), (row-1, col), (row+1, col)):
        if 0 <= r < n and 0 <= c < n:
            j = n*r + c
            s = list(board)
            s[z], s[j] = s[j], 0
            yield board[j], tuple(s)


def oracle(n, board, w):
    # Parity of the full permutation vs the blank's checkerboard colour.
    seen = set()
    cycles = 0
    for p in range(n*n):
        if p in seen:
            continue
        cycles += 1
        while p not in seen:
            seen.add(p)
            p = (board[p]-1) % (n*n)
    r, c = divmod(board.index(0), n)
    if (n*n-cycles-r-c) % 2:
        return -1
    # Standard forward A*, tuple keys, full g labels and a freshly summed bound.
    target = tuple(range(1, n*n)) + (0,)
    state = tuple(board)
    lookup = [[0] + [w[j+1]*(abs(i//n-j//n)+abs(i%n-j%n))
                     for j in range(n*n-1)] for i in range(n*n)]
    best = {state: 0}
    fringe = [(0, 0, state)]
    expanded = 0
    while fringe:
        _, neg, state = heappop(fringe)
        if -neg != best[state]:
            continue
        if state == target:
            return -neg
        expanded += 1
        if expanded % 4096 == 0:
            gate()
        for moved, nxt in moves(n, state):
            cost = w[moved] - neg
            if cost < best.get(nxt, cost+1):
                best[nxt] = cost
                h = sum(lookup[i][v] for i, v in enumerate(nxt))
                heappush(fringe, (cost+h, -cost, nxt))
    raise AssertionError("unexpected empty frontier")


def corners():
    # Entire radius-six neighbourhood, both directions of final slide and parity twins.
    for n in (3, 4):
        goal = tuple(range(1, n*n)) + (0,)
        q = deque([(goal, 0)])
        seen = {goal}
        while q:
            b, depth = q.popleft()
            i, j = [i for i, t in enumerate(b) if t][:2]
            bad = list(b)
            bad[i], bad[j] = bad[j], bad[i]
            w = [0] + [1000 if t % 2 else 1 for t in range(1, n*n)]
            yield n, list(b), [0] + [1]*(n*n-1), depth
            yield n, list(b), w, oracle(n, b, w)
            yield n, bad, w, -1
            if depth < 6:
                for _, child in moves(n, b):
                    if child not in seen:
                        seen.add(child)
                        q.append((child, depth + 1))


def verify(source, previous, kit):
    start = gate()
    expected = prepare(source, previous, kit)
    solvers = load_solvers()
    reference = {}
    for key, want in expected.items():
        data = cases((WORK/key/filename(key)).read_bytes())
        values = []
        for puzzle, answer in zip(data, want, strict=True):
            gate()
            result = oracle(*puzzle)
            assert result == answer, (key, puzzle, result, answer)
            for who, solve in solvers.items():
                assert solve(*puzzle) == result, (key, who, puzzle)
            values.append(result)
        reference[key] = values
        print(key, len(values), "OK", low, flush=True)
    extra = {3: 0, 4: 0}
    for n, b, w, want in corners():
        gate()
        for who, solve in solvers.items():
            assert solve(n, b, w) == want, (who, n, b, w)
        extra[n] += 1
    save("oracle.json", reference)
    report = {"python": sys.version, "mask": CORE, "first_MiB": start, "min_MiB": low,
              "sizes": {v: (WORK/v/"main.py").stat().st_size for v in "AB"},
              "files": len(reference), "public_byte_matches": 2, "radius_tests_per_solver": extra,
              "checked_per_solver": sum(map(len, reference.values())),
              "oracle_sha256": sha256((OUT/"oracle.json").read_bytes()).hexdigest()}
    save("checks.json", report)
    print(report, flush=True)


if __name__ == "__main__":
    verify(*map(Path, sys.argv[1:]))
