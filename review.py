"""Independent Windows 3.13 replay. Only committed anonymous inputs are used."""
import ctypes as ct
import hashlib
import json
import os
from pathlib import Path
import random
import shutil
import subprocess as sp
import sys
import time
import tarfile

ROOT = Path(__file__).resolve().parent
WORK = ROOT / "work"
DATA = ROOT / "evidence"
BUILD = "2fd41ef24e4e5f3953c9ac209fa950088f9f4f41"
PRIMARY = [f"synthetic{i:02}" for i in range(1,11)]
PUBLIC = ["ex1-brief","ex2-edges","p1-practice"]
STRESS = ["large-0","loose-0","mixed-0","pairs-0"]
HELD = ["large","loose","pairs"]
EDGE = [f"single{i}" for i in range(8)] + ["special","transpose"]
NAMES = PRIMARY + PUBLIC + STRESS + EDGE + HELD
GROUPS = {"synthetic":PRIMARY, "public":PUBLIC, "stress":STRESS, "fixed":PRIMARY+PUBLIC+STRESS,
          "boundary":EDGE, "holdout":HELD, "all":NAMES}
k = ct.WinDLL("kernel32", use_last_error=True)
papi = ct.WinDLL("psapi", use_last_error=True)
U64, DWORD, PTR = ct.c_uint64, ct.c_uint32, ct.c_void_p
class Mem(ct.Structure):
    _fields_ = [("length", DWORD), ("load", DWORD), ("total", U64), ("avail", U64), ("rest", U64 * 5)]
class PM(ct.Structure):
    _fields_ = [("size",DWORD),("faults",DWORD),("peakws",U64),("ws",U64),("pool",U64*4),("page",U64),("peakpage",U64)]
def ok(r):
    if not r:
        raise ct.WinError(ct.get_last_error())
def gate():
    m = Mem(ct.sizeof(Mem))
    while True:
        ok(k.GlobalMemoryStatusEx(ct.byref(m)))
        if m.avail >= 1536*2**20:
            return m.avail//2**20
        print("RAM pause",m.avail//2**20,flush=True)
        time.sleep(10)
def pin():
    assert sys.version_info[:2] == (3,13) and ct.sizeof(PTR)==8 and __debug__
    gate()
    mask = int(os.environ.get("REVIEW_MASK","4096"))
    assert mask > 0 and mask.bit_count()==1
    ok(k.SetProcessAffinityMask(PTR(-1),U64(mask)))
    return mask
def sha(data):
    return hashlib.sha256(data).hexdigest()
def save(name,obj):
    DATA.mkdir(exist_ok=True)
    (DATA/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2)+"\n",encoding="utf8",newline="\n")
def setup(repo,kit):
    mask = pin()
    WORK.mkdir(exist_ok=True)
    (WORK/"run").mkdir(exist_ok=True)
    (WORK/"tmp").mkdir(exist_ok=True)
    (WORK/"empty").mkdir(exist_ok=True)
    (WORK/"empty/main.py").write_bytes(b"pass\n")
    kit = Path(kit).resolve()
    manifest = json.loads((kit/"kit.json").read_bytes())
    assert manifest["competition"]=="u-bryanphan-kenken-cage-blitz-fastest-arithmetic-grid-b0c50530"
    for row in manifest["files"]:
        blob = (kit/row["path"]).read_bytes()
        assert len(blob)==row["size"] and sha(blob)==row["sha256"]
    with tarfile.open(kit/"harness/harness-src.tar.gz") as archive:
        src = archive.extractfile("grader/code-heat.ts").read()
        assert sha(src)+"  grader/code-heat.ts" in (kit/"harness/SOURCES.sha256").read_text()
    rules = (kit/"RULES.txt").read_text(encoding="utf8").splitlines()
    yaml = (kit/"competition.yaml").read_text(encoding="utf8").splitlines()
    sections = []
    for name, lines, prefixes in [
            ("RULES.txt", rules, ("**Answers are compared","An entry must pass","- Your program is","- The input is","- The answer file","- Each test has","- Each run has","- Each entry is run twice","The make.fun team wrote the hidden","Across the files there are also")),
            ("competition.yaml",yaml,('- "Ranking:', '- "Contenders:', '- "Source:', '- "Repository:', '- "Compiled code:', "deadline:", "transcripts_required:", "license:", "repo_created_after_open:", "max_per_day:", "playoff_rounds:", "entry_fee:", "amount_usd: 0.95", "source_only:"))]:
        sections += [f"{name} L{i}  {s}" for i,s in enumerate(lines,1) if s.strip().startswith(prefixes)]
    DATA.mkdir(exist_ok=True)
    (DATA/"spec.txt").write_text("\n\n".join(sections)+"\n",encoding="utf8",newline="\n")
    def git(*args):
        return sp.check_output(["git","-C",repo,*args])
    root = BUILD+":evidence/blind"
    names = git("ls-tree","-r","--name-only",root).decode().splitlines()
    files = ["A.py","B.py","domains.txt"]+sorted(x for x in names if x.startswith("cases/"))
    assert set(files[3:])=={f"cases/{n}.{ext}" for n in NAMES for ext in ("in","out")}
    data = sp.check_output(["git","-C",repo,"cat-file","--batch"],input="".join(root+"/"+f+"\n" for f in files).encode())
    import io
    stream=io.BytesIO(data)
    hashes={}
    for f in files:
        oid,typ,n=stream.readline().split()
        assert typ==b"blob"
        blob=stream.read(int(n))
        assert stream.read(1)==b"\n"
        hashes[f]=dict(oid=oid.decode(),size=len(blob),sha256=sha(blob))
        if f.startswith("cases/"):
            name=Path(f).stem
            path=WORK/("inputs/"+name if f.endswith(".in") else "refs")/Path(f).name
            path.parent.mkdir(exist_ok=True,parents=True)
            path.write_bytes(blob)
            if name in PUBLIC:
                other=kit/"examples"/("input" if f.endswith(".in") else "reference")/path.name
                assert blob==other.read_bytes()
        else:
            for arm in "AB":
                dest=WORK/arm
                dest.mkdir(exist_ok=True)
                if f in (arm+".py","domains.txt"):
                    (dest/("main.py" if f.endswith(".py") else f)).write_bytes(blob)
    save("sources.json",dict(commit=BUILD,mask=mask,free_mib=gate(),python=sys.version,kit_manifest=sha((kit/"kit.json").read_bytes()),kit=manifest,heat_sha256=sha(src),files=hashes))
    print("Kit/hash checks OK.",len(files),"blobs.",gate(),"MiB free")
def grade(kit,python_bin):
    pin()
    kit=Path(kit).resolve()
    py=Path(python_bin).resolve()
    assert sha((py/"python3.13.exe").read_bytes())==sha(Path(sys.executable).read_bytes())
    env = {s:v for s,v in os.environ.items() if s.upper() in ("SYSTEMROOT","WINDIR","COMSPEC","PATHEXT","PATH","SYSTEMDRIVE")}
    env.update(TMP=str(WORK/"tmp"),TEMP=str(WORK/"tmp"),HOME=str(WORK/"empty"),USERPROFILE=str(WORK/"empty"),PATH=str(py)+os.pathsep+os.environ["PATH"],UV_THREADPOOL_SIZE="1",NODE_OPTIONS="--v8-pool-size=1")
    for arm in "AB":
        gate()
        p=sp.run(["node","cli/makefun.mjs","grade-local","--kit",".","--bot",str(WORK/arm),"--driver","process"],cwd=kit,env=env,capture_output=True)
        print(arm,p.returncode,p.stderr.decode(errors="replace")[-750:],p.stdout[:260])
        p.check_returncode()
        (DATA/f"grade-{arm}.txt").write_bytes(p.stdout)
def child(name,arm,env):
    mem=gate()
    dest=WORK/(arm if arm!="N" else "empty")
    out=WORK/"run"/(name+".out")
    if out.exists():
        out.unlink()
    env.update(MAKEFUN_INPUT_DIR=str(WORK/"inputs"/name), MAKEFUN_BOT_DIR=str(dest),MAKEFUN_OUTPUT_DIR=str(WORK/"run"))
    start=time.perf_counter_ns()
    with sp.Popen([sys.executable,"-P","-s",str(dest/"main.py")],stdin=sp.DEVNULL,stdout=sp.DEVNULL,stderr=sp.PIPE,cwd=WORK/"run",env=env) as proc:
        err=proc.communicate(timeout=10)[1]
        wall=time.perf_counter_ns()-start
        assert proc.returncode==0, (arm,name,err)
        handle=PTR(int(proc._handle))
        created,exited,system,user,cycles=[U64() for _ in range(5)]
        ok(k.GetProcessTimes(handle,*map(ct.byref,(created,exited,system,user))))
        ok(k.QueryProcessCycleTime(handle,ct.byref(cycles)))
        pm=PM(ct.sizeof(PM))
        ok(papi.GetProcessMemoryInfo(handle,ct.byref(pm),ct.sizeof(pm)))
    digest=None
    if arm!="N":
        data=out.read_bytes()
        assert data.split()==(WORK/"refs"/out.name).read_bytes().split(), (name,arm)
        digest=sha(data)
    return [mem,wall,user.value*100,system.value*100,cycles.value,pm.peakws,pm.peakpage,digest]
def cold():
    pin()
    rng=random.Random(0xCA6E27)
    env={s:v for s,v in os.environ.items() if s.upper() in ("SYSTEMROOT","WINDIR","COMSPEC","PATHEXT","PATH","SYSTEMDRIVE")}
    env.update(TMP=str(WORK/"tmp"), TEMP=str(WORK/"tmp"))
    with (DATA/"cold.jsonl").open("x",encoding="ascii",newline="\n") as log:
        for block in range(12):
            for rd in range(7):
                order=list("ABN")
                rng.shuffle(order)
                for arm in order:
                    for name in (NAMES if block%2==0 else PRIMARY):
                        result=child(name,arm,env)
                        print(json.dumps([block,rd,arm,name]+result,separators=(",",":")),file=log,flush=True)
                print(time.strftime("%H:%M:%S"),block,rd,gate(),flush=True)
if __name__=="__main__":
    {"setup":setup,"grade":grade,"cold":cold}[sys.argv[1]](*sys.argv[2:])
