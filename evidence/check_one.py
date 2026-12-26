"""One private, unaltered preRun log vs one exact candidate. Diagnostic only.
Usage: python -B check_one.py kenkencage   (or tsp or knight)
No packaging. No archive or chat text written. Prints a subset of the local kit's JSON.
"""
import ctypes, hashlib, json, os, subprocess, sys
from pathlib import Path

if not __debug__:
    raise RuntimeError("Run with asserts")
k = ctypes.windll.kernel32
assert k.SetProcessAffinityMask(ctypes.c_void_p(-1),8)

def gate():
    m=(ctypes.c_ulonglong*8)()
    m[0]=64
    assert k.GlobalMemoryStatusEx(ctypes.byref(m))
    if m[2]>>20 < 1536: raise SystemExit("Low RAM")
    return m[2]>>20

def sha(f):
    with f.open("rb") as stream:
        return hashlib.file_digest(stream,"sha256").hexdigest()

def git(repo,*args):
    return subprocess.check_output(["git","--no-optional-locks","-C",repo,*args]).decode().strip()

gate()
t=sys.argv[1]
assert t in ("kenkencage","tsp","knight")
here=Path(__file__).resolve().parent
w=here.parents[2]
scratch=here.parents[1]/"check-work"/t
scratch.mkdir(exist_ok=True,parents=True)
loc=json.loads((here/"locators.json").read_bytes())
inv=json.loads(git(w/"five-provenance-20261227/repo","show",loc["inventoryCommit"]+":evidence/"+t+".json"))
a=inv["candidates"]["blindB" if t=="kenkencage" else "fixplan"]
pre=loc["titles"][t]["nativeSessions"]["preRun"]
f=Path(os.environ["CODEX_HOME"])/"sessions/2026/12/26"/pre["nativeFile"]
kit=w/inv["kit"]["folder"]
repo=w/("knight-prov/entry" if t=="knight" else "kt-local/"+t)

def validate():
    assert sha(f)==pre["sha256"]
    assert git(repo,"rev-parse","HEAD")==a["commit"]==loc["titles"][t]["candidate"]
    assert not git(repo,"status","--porcelain")
    for p,j in a["files"].items():
        assert sha(repo/p)==j["sha256"]
    for p,h in inv["kit"]["fileChecks"].items():
        assert sha(kit/p)==h

validate()
safe={"SYSTEMROOT","WINDIR","COMSPEC","SYSTEMDRIVE","PATH","PATHEXT","PROCESSOR_ARCHITECTURE","PROGRAMFILES","PROGRAMFILES(X86)"}
env={x:y for x,y in os.environ.items() if x.upper() in safe}
env.update(HOME=str(scratch),USERPROFILE=str(scratch),APPDATA=str(scratch/"app"),LOCALAPPDATA=str(scratch/"local"),
           TEMP=str(scratch),TMP=str(scratch),CODEX_HOME=str(scratch/"home"),GIT_TERMINAL_PROMPT="0",
           UV_THREADPOOL_SIZE="1",NODE_OPTIONS="--v8-pool-size=1",PATH=str(kit.parent/"bin")+os.pathsep+env["PATH"])
ram=gate()
result=subprocess.run(["node","cli/makefun.mjs","check","--kit",".","--repo",repo,"--transcripts",f,"--json"],
                     cwd=kit,env=env,capture_output=True,stdin=subprocess.DEVNULL,timeout=75)
out=json.loads(result.stdout)
assert out["commit"]==a["commit"] and Path(out["transcripts"]).resolve()==f.resolve()
validate()
checks={j["check"]:j["status"] for j in out["checks"]}
picked={j["check"]:j["reason"] for j in out["checks"] if j["check"] in
        ("thinking_reproduces","thinking_revised","thinking_turns","transcripts_run_record")}
assert checks["transcripts_run_record"]=="fail" and result.returncode==1
assert not any(s.lower() in json.dumps(picked).lower() for s in (str(w).split("\\")[1]+"\\\\","users\\\\","@","http:","https:"))
print(json.dumps(dict(title=t,commit=a["commit"],localRepo=repo.relative_to(w).as_posix(),
        kit=inv["kit"]["folder"],kitSHA256=inv["kit"]["fileChecks"],nativeFile=f.name,nativeSHA256=pre["sha256"],
        launchRAMMiB=ram,localCheckTime=out["received_at"],exitCode=result.returncode,
        stderrBytes=len(result.stderr),stdoutSHA256=hashlib.sha256(result.stdout).hexdigest(),
        status=checks,selectedReasons=picked),indent=2))
