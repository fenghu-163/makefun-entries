"""Read-only checks of the existing WeightedTile worktrees. Run from makefun-bounties."""
import ctypes
import hashlib
import json
import os
from pathlib import Path
import subprocess as sp
import time

if not __debug__:
    raise RuntimeError("Assertions required")
kernel = ctypes.windll.kernel32
assert kernel.SetProcessAffinityMask(ctypes.c_void_p(-1), 8)
work = Path(__file__).resolve().parent / "work"
work.mkdir(exist_ok=True)
os.environ.update(TMP=str(work), TEMP=str(work), GIT_OPTIONAL_LOCKS="0", GIT_NO_REPLACE_OBJECTS="1",
                  UV_THREADPOOL_SIZE="1", NODE_OPTIONS="--v8-pool-size=1")
kit = Path("weightedtile-astra-20261226/kit").resolve()
os.environ["PATH"] = str(kit.parent / "bin") + os.pathsep + os.environ["PATH"]
src = Path("weightedtile-build-20261227/entry")
base = work / "base"
launch = work / "launch"
A = "47cad9d05266459307f7129f375402f398dbde55"
B = "1ef7615ae10a02eae17c5dafa1261fd01428e729"
R = "f3f79176e1054db55bf61be0a636e854e2595341"
blob = "ca94d5e9dfb47aa0100936d4b90f12ff725023b4"


def gate():
    mem = (ctypes.c_ulonglong * 8)()
    mem[0] = 64
    while True:
        assert kernel.GlobalMemoryStatusEx(mem)
        if mem[2] >= 1536 * 2**20:
            return mem[2] // 2**20
        time.sleep(5)


def git(*args, repo=src):
    return sp.check_output(["git", "-C", repo, *args]).decode().strip()


def sha(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def inspect(path, pin):
    assert git("rev-parse", "HEAD", repo=path) == pin
    assert not git("status", "--porcelain", "-uall", repo=path)
    files = {}
    for line in git("ls-tree", "-rl", pin, repo=path).splitlines():
        mode, kind, oid, size, name = line.split()
        p = path / name
        assert mode == "100644" and kind == "blob" and p.stat().st_size == int(size)
        assert git("hash-object", "--no-filters", name, repo=path) == oid
        files[name] = dict(gitBlob=oid, bytes=int(size), sha256=sha(p))
    assert set(files) == {p.name for p in path.iterdir() if p.name != ".git"}
    return dict(path=path.relative_to(Path.cwd()).as_posix() if path.is_absolute() else path.as_posix(), commit=pin, tree=git("rev-parse", pin+"^{tree}"), files=files)


print("Memory MiB", gate(), flush=True)
prov = json.loads(git("show", "db55bd21:evidence/weightedtile.json", repo="five-provenance-20261227/repo"))
manifest = json.loads((kit / "kit.json").read_bytes())
assert manifest["phase"] == "dev" and manifest["competition"] == prov["slug"]
assert manifest["bundle_sha256"] == prov["kit"]["bundleSHA256"]
assert len(manifest["files"]) == 15
for item in manifest["files"]:
    p = kit / item["path"]
    assert p.stat().st_size == item["size"] and sha(p) == item["sha256"], p
for name, digest in prov["kit"]["fileChecks"].items():
    assert sha(kit / name) == digest

assert git("rev-parse", B+"~5") == A
assert git("rev-parse", R+"^") == git("rev-parse", "42b82148^") == git("rev-parse", "885cc300^") == B
assert git("rev-parse", "962d3e3e~2") == R
assert git("diff", "--name-status", B, R) == "A\tREADME.md"
assert git("diff", "--numstat", A, B) == "17\t6\tmain.py"
assert git("rev-parse", "42b82148:evidence/blind/A.py") == git("rev-parse", A+":main.py")
assert git("rev-parse", "42b82148:evidence/blind/B.py") == git("rev-parse", "885cc300:blind/B/main.py") == blob
assert blob in git("show", "cc5492ac:REVIEW.md", repo="weightedtile-blind-20261227/repo")
assert json.loads(git("show", "38b88c14:evidence/blobs.json", repo="weightedtile-blind2-20261227"))["blind/B/main.py"] == blob
pins = [inspect(src, A), inspect(base, B), inspect(launch, R)]
assert B == prov["candidates"]["fixplan"]["commit"] and pins[1]["files"] == prov["candidates"]["fixplan"]["files"]
assert pins[1]["files"]["main.py"]["gitBlob"] == blob
assert pins[2]["files"] == {**pins[1]["files"], "README.md": pins[2]["files"]["README.md"]}
out = work / time.strftime("%Y%m%d-%H%M%S")
out.mkdir()
print(out, flush=True)
report = dict(trees=pins, kitManifestSHA256=sha(kit / "kit.json"), kitBundleId=manifest["bundle_sha256"],
              verifiedKitFiles=len(manifest["files"]), runs=[])
for path, pin, prior in [(base, B, "base-grade.out"), (launch, R, "grade.out")]:
    before = gate()
    cmd = ["node", "cli/makefun.mjs", "grade-local", "--kit", ".", "--bot", str(path.resolve()),
           "--commit", pin, "--driver", "process", "--json"]
    q = sp.run(cmd, cwd=kit, capture_output=True)
    dest = out / (pin[:8] + ".json")
    dest.write_bytes(q.stdout)
    print(pin, before, q.returncode, q.stderr.decode(), flush=True)
    assert q.returncode == 0 and not q.stderr
    result = json.loads(q.stdout)
    bot = result["bot"]
    assert bot["commit"] == pin and not bot["dirty"] and bot["source"] == "commit"
    assert result["competition"] == prov["slug"] and result["phase"] == "dev"
    assert result["valid"] and result["l1"]["reproduced"] and result["status"] == "finished"
    scores = result["result"]["performance"]["scores"]
    assert scores["score"] == 100 and scores["tests_passed"] == scores["tests_total"] == 2
    old = json.loads(git("show", "4cb07e4f:evidence/" + prior))
    assert bot["snapshot_sha256"] == old["bot"]["snapshot_sha256"] and bot["commit"] == old["bot"]["commit"]
    for key in ("action_log_sha256", "result_sha256", "examples"):
        assert result[key] == old[key], key
    report["runs"].append(dict(file=dest.name, sha256=sha(dest), ramMiB=before, exit=q.returncode, scores=scores))
    print(scores, bot["snapshot_sha256"], flush=True)
assert pins == [inspect(src, A), inspect(base, B), inspect(launch, R)]
(out / "verification.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf8", newline="\n")

