"""Read-only metadata audit in the original makefun-bounties layout. No export of chat text.
Run with python -B audit.py. Requires the original local Git mirrors, bridge and Orca indexes.
The sole network read is git ls-remote for the named transfer heads. No checkout or bundling.
"""
import collections, ctypes, hashlib, io, json, os, re, sqlite3, subprocess, sys, tarfile
from pathlib import Path
from datetime import datetime, timedelta, timezone

if not __debug__:
    raise RuntimeError("Run with asserts")
kernel = ctypes.windll.kernel32
assert kernel.SetProcessAffinityMask(ctypes.c_void_p(-1), 8)

def gate():
    m = (ctypes.c_uint64 * 8)()
    m[0] = 64
    assert kernel.GlobalMemoryStatusEx(ctypes.byref(m))
    if m[2] >> 20 < 1536:
        raise SystemExit("Insufficient available RAM for rerun")

gate()
here = Path(__file__).resolve().parent
root = here.parents[2]
os.environ["TMP"] = os.environ["TEMP"] = str(here.parents[1])
loc = json.loads((here / "locators.json").read_bytes())
# verify.py is a separate, sequential pass. Pin the exact input used here.
assert hashlib.sha256((here/"locators.json").read_bytes()).hexdigest() == "f68fa6c454ac84c35ccf4a98c221a35a1c5cef959cfae2c44c1daedc1b641927"
run = loc["commonRoute"]["runId"]
codex = Path(os.environ["CODEX_HOME"])
bridge = Path(os.environ.get("MUSE_ORCA_CONFIG_DIR", Path.home()/".config/muse-orca-bridge"))
assert json.loads((bridge/"coordinator.json").read_bytes())["handle"] == loc["commonRoute"]["coordinatorHandle"]

def connect(path):
    db = sqlite3.connect(path.as_uri()+"?mode=ro", uri=True, timeout=2)
    db.execute("pragma query_only=on")
    db.execute("pragma cache_size=-512")
    db.execute("pragma temp_store=memory")
    db.row_factory = sqlite3.Row
    return db

orca = connect(Path(os.environ["APPDATA"])/"orca/orchestration.db")
state = connect(codex/"state_5.sqlite")

def git(repo,*args):
    return subprocess.check_output(["git","--no-optional-locks","-C",root/repo,*args])

def sha(b):
    return hashlib.sha256(b).hexdigest()

def only(rows):
    item, = rows
    return item

def title_inv(t):
    return json.loads(git("five-provenance-20261227/repo","show",loc["inventoryCommit"]+":evidence/"+t+".json"))

bridge_calls = []
with (bridge/"audit.ndjson").open("rb") as stream:
    for index, raw in enumerate(stream,1):
        if run.encode() not in raw or b'worker_start' not in raw:
            continue
        x = json.loads(raw)
        args = x.get("args",{})
        if x.get("tool")=="worker_start" and x.get("ok") and args.get("run_id")==run and args.get("agent")=="codex":
            end = datetime.fromisoformat(x["ts"].replace("Z","+00:00"))
            bridge_calls.append((index, end-timedelta(milliseconds=x["ms"]), end, args))

# Match dispatch seconds to successful intervals and redacted spec lengths. This is a
# correlation only. A launch receipt is not proof of the initiating person's message.
def native(record):
    did = record["dispatch"]
    dr = only(orca.execute("""select t.id,t.spec,d.dispatched_at,d.creator_handle,d.assignee_handle,
        d.starter_person,t.parent_id,d.creator_orca_session_id,d.creator_dispatch_id,d.chat_lineage
        from tasks t join dispatch_contexts d on t.id=d.task_id and t.run_id=d.run_id
        where d.id=? and d.run_id=? and d.status='completed'""",(did,run)))
    assert dr["id"]==record["task"] and dr["creator_handle"]==loc["commonRoute"]["coordinatorHandle"]
    assert dr["starter_person"]=="owner"
    assert all(dr[k] is None for k in ("parent_id","creator_orca_session_id","creator_dispatch_id","chat_lineage"))
    sec = datetime.fromisoformat(dr["dispatched_at"]).replace(tzinfo=timezone.utc)
    units = len(dr["spec"].encode("utf-16-le"))//2
    line,start,end,args = only(row for row in bridge_calls
        if row[1] < sec + timedelta(seconds=1) and row[2] >= sec and row[3].get("spec")==f"<{units} chars>")
    assert re.fullmatch(r"<\d+ chars>",args["title"]) and set(args)=={"run_id","agent","model","effort","title","spec"}
    th = only(state.execute("""select id,rollout_path,attached_thread_parent_id from threads
        where instr(first_user_message,?)>0 and lower(replace(replace(cwd,char(92),'/'),'//?/',''))=?""",
        ("orca orchestration brief --dispatch "+did,root.as_posix().lower())))
    assert not th["attached_thread_parent_id"]
    assert not state.execute("select 1 from thread_spawn_edges where child_thread_id=?",(th["id"],)).fetchone()
    f = Path(th["rollout_path"]).resolve()
    assert f.name==record.get("nativeFile",f.name) and th["id"]==record.get("nativeId",th["id"])
    assert f == (codex/"sessions"/f.name[8:18].replace("-","/")/f.name).resolve()
    h = hashlib.sha256()
    user, usage, matches, meta, hits = [],0,[],[],{}
    with f.open("rb") as stream:
        for i, b in enumerate(stream,1):
            h.update(b)
            obj=json.loads(b)
            p=obj["payload"]
            if obj["type"]=="session_meta":
                assert th["id"]==p["id"] and p["source"]=="cli"
                assert not any(p.get(k) for k in ("parent_thread_id","parent_id","forked_from_id","attached_thread_parent_id"))
                meta.append(len(p["base_instructions"]["text"]))
            if obj["type"]=="event_msg" and p.get("type")=="token_count" and p.get("info"):
                usage+=1
            if obj["type"]!="response_item":
                continue
            if p.get("type")=="message" and p.get("role")=="user":
                if i==8: assert b"AGENTS.md instructions" in b
                if i==12: assert b"You are a worker started by Orca" in b and did.encode() in b
                user.append(i)
            if p.get("type")=="custom_tool_call_output":
                parts=p["output"]
                for part in ([parts] if isinstance(parts,str) else parts):
                    text=part if isinstance(part,str) else part.get("text","")
                    if text.startswith("{"):
                        try: text=json.loads(text).get("output",text)
                        except (ValueError, AttributeError): pass
                    if isinstance(text,str) and dr["spec"] in text.replace("\r\n","\n"):
                        matches.append(i)
            if i in pointers.get(did,[]) and p.get("type")=="custom_tool_call":
                tags=("apply_patch","Add File:","Update File:","Copy-Item","Set-Content","write_bytes","write_text",
                      "main.py","build.py","verify.py","domains.txt","candidate.py","A.py","B.py","BN.py")
                hits[i]=[k for k in tags if k in p["input"]]
    assert set(hits)==set(pointers.get(did,[]))
    assert user==[8,12] and only(meta)>0 and usage>0
    assert h.hexdigest()==record.get("sha256",h.hexdigest())
    out=dict(nativeFile=f.name, nativeId=th["id"],sha256=h.hexdigest(),bytes=f.stat().st_size,
             lastUTC=obj["timestamp"],dispatch=did,userRows=user,baseInstructionChars=only(meta),usageEvents=usage,
             fullTaskSpecOutputRows=matches,bridgeAuditRow=line,bridgeEndUTC=end.isoformat(),specUtf16Units=units)
    if hits: out["toolInputKeywordsByRow"]=hits
    return out

# Keywords point to lines for human inspection. No inferred write, acceptance or authorship.
pointers={
    "ctx_d252305797f4":[165,172,191,198,248,256,273,405,485],
    "ctx_9c0411592c74":[138,145,159,290],
    "ctx_82c9d0d0bd5c":[88,95,294,301,331,366,374,401,513],
    "ctx_58c05dcda515":[76,116,127,249,395,424,431,544,567,581],
    "ctx_bc3f84fb5798":[74,93,126,246,287,335,357,407,413],
}

def markers(raw):
    q = json.loads(raw)
    assert q["ok"]
    j=q["result"]
    entries=j.get("entries",j.get("transcript",{}).get("messages",[]))
    limited=j.get("limited",j.get("transcript",{}).get("limited"))
    assert limited or j.get("contentComplete") is False
    roles=collections.Counter(a.get("role","?") for a in entries)
    out=dict(sha256=sha(raw),limited=limited,roles=dict(roles))
    for key in ("orcaSessionId","dispatchId","contentComplete","clipping"):
        if key in j: out[key]=j[key]
    if roles["user"]:
        users=[json.dumps(a,ensure_ascii=False) for a in entries if a.get("role")=="user"]
        out["userBriefIds"]=[s for data in users for s in re.findall(r"brief --dispatch (ctx_[a-f0-9]{12})",data)]
        out["userWithAgentsMarker"]=sum("AGENTS.md instructions" in u for u in users)
    return out

def legacy(t,src,inv):
    old=inv["legacyPreRunOnly"]
    raw=git(src[0],"show",src[1]+":transcripts.tar.gz")
    assert sha(raw)==old["filteredArchiveSHA256"]
    folder=root/(t+"-astra-20261226")
    native=inv["nativeLocatorsOnly"]["preRun"]
    with tarfile.open(fileobj=io.BytesIO(raw),mode="r:gz") as tf:
        member=only(tf.getmembers())
        assert member.isfile() and member.size<2**20 and Path(member.name).name==native["nativeFile"]
        x=tf.extractfile(member).read()
    assert sha(x)!=native["sha256"] and (folder/"session"/native["nativeFile"]).read_bytes()==x
    user=[]
    spec=only(orca.execute("select spec from tasks where id=?",(loc["titles"][t]["nativeSessions"]["preRun"]["task"],)))["spec"]
    spec_lines=spec.splitlines()
    task_matches={}
    for i,ln in enumerate(x.splitlines(),1):
        r=json.loads(ln)
        p=r.get("payload",{})
        if r["type"]=="response_item" and p.get("type")=="custom_tool_call_output":
            fields=json.dumps(p["output"],ensure_ascii=False)
            match=[n for n,s in enumerate(spec_lines,1) if s and s in fields]
            if match: task_matches[i]=match
        if r["type"]=="response_item" and p.get("type")=="message" and p.get("role")=="user":
            user.append(dict(row=i,redactionMarker=b"redact" in ln.lower(),workerMarker=b"You are a worker started by Orca" in ln,
                  originalDispatchPresent=only(native["workerBriefDispatchIds"]).encode() in ln,
                  agentsMarker=b"AGENTS.md instructions" in ln))
    assert sha((folder/old["legacyTransportScript"]).read_bytes())==old["scriptSHA256"]
    assert sha((folder/old["prerunCheckFile"]).read_bytes())==old["fileSHA256"]
    assert sha((folder/old["bundleError"]).read_bytes())==old["bundleErrorSHA256"]
    assert "transcripts_run_record" in old["failed"]
    return dict(archiveSHA256=sha(raw),onlyMember=member.name,memberSHA256=sha(x),bytes=len(x),
        rows=i,userRows=user,localFolder=folder.name,taskSpecLineCount=len(spec_lines),
        specLinesVerbatimByToolOutputRow=task_matches,
        **{k:old[k] for k in ("sourceCommit","failed","prerunCheckFile","bundleError","legacyTransportScript","archiveWriteLines")})

def sources():
    folders={
        "kenkencage":["kenkencage-astra-20261226/transfer","kenkencage-plan-20261227/plan-transfer",
                      "kenkencage-build-20261227/repo","kenkencage-blind-20261227/repo","kenkencage-plan2-20261227"],
        "tsp":["tsp-build"]*5,
        "knight":["knight-build-20261227/repo"]*3+["knight-blind-20261227/repo"]}
    for t,dirs in folders.items():
        for phase,repo in zip(("preRun","plan","build","blind","plan2"),dirs):
            yield t,phase,repo,loc["titles"][t]["nativeSessions"][phase]
    for k,r in enumerate(loc["laterProvenanceChecks"]):
        yield ("kenkencage+tsp" if k<2 else "knight"),("audit1","audit2","audit")[k],("kt-prov" if k<2 else "knight-prov/report"),r
    yield "knight","replacementStudy","knight-replace-20261227/repo",dict(
        dispatch="ctx_ef6d01ca305f",task="task_f5efe19e9bf9",transferBranch="transfer-20261227-knight-replace",
        transferCommit="37edb5c529745f0c286100340456afdd32d348f6")

# Include shared indexes, without treating those planning sessions as developers.
shared={
    "five-readiness":"2ca01df71a5537073f13516e71e984f561824e10",
    "five-fixplan":"1f89780b76f1581067cb539226b5b284541906c0",
    "five-provenance":loc["inventoryCommit"],
    "five-runbook":"e080e5c2da2a800d39adef4c8a23a6e9b3233042",
    "five-runbook-blind":"c736d0679035eff5397a00830efef8f9f1118cda",
    "five-freeze":"ce917318c59ac83c797a552dc910dd9820edca2d"}

def tree(repo,commit):
    return {line.split("\t")[1]:line.split()[2] for line in git(repo,"ls-tree","-r",commit).decode().splitlines()}

def inspect_json(repo,paths,already,text_grades):
    # Deduplicate across inherited trees. Keep no contents from JSON or Orca views.
    oids=sorted({oid for p,oid in paths.items() if p.lower().endswith(".json")}-already)
    if not oids: return
    with subprocess.Popen(["git","--no-optional-locks","-C",root/repo,"cat-file","--batch"],
                          stdin=subprocess.PIPE,stdout=subprocess.PIPE) as proc:
        for oid in oids:
            proc.stdin.write(oid.encode()+b"\n")
            proc.stdin.flush()
            got,kind,size=proc.stdout.readline().split()
            assert got.decode()==oid and kind==b"blob" and int(size)<10_000_000
            raw=proc.stdout.read(int(size))
            assert len(raw)==int(size) and proc.stdout.read(1)==b"\n"
            try:
                obj=json.loads(raw)
            except ValueError:
                name=only(k for k in paths if paths[k]==oid)
                assert repo=="tsp-build" and re.fullmatch("evidence/review/[123][XY]-grade[.]json",name)
                assert raw.startswith(b"u-bryanphan-exact-tsp-tour-blitz-")
                assert not any(k in raw for k in (b'"run"',b'"prompt"',b'"manifest"'))
                text_grades[name]=oid
                obj=None
            if isinstance(obj,dict):
                assert not isinstance(obj.get("run"),dict) or "prompt" not in obj["run"]
                assert not isinstance(obj.get("manifest"),dict) or not obj["manifest"].get("run")
                assert not (isinstance(obj.get("prompt"),dict) and "origin" in obj["prompt"])
            already.add(oid)
        proc.stdin.close()
        assert proc.wait()==0

def main():
    allrows=list(sources())
    for k,v in shared.items():
        allrows.append(("shared",k,k+"-20261227"+("" if k=="five-freeze" else "/repo"),
                        dict(transferBranch="transfer-20261227-"+k,transferCommit=v)))
    refs=["refs/heads/"+r["transferBranch"] for _,_,_,r in allrows]
    heads={line.split()[1]:line.split()[0] for line in git("kt-prov","ls-remote","--heads","origin",*refs).decode().splitlines()}
    assert len(heads)==len(refs)==24
    checked,archives,exports,targets={}, {}, {}, {}
    inspected=set()
    text_grades={}
    for t,record in loc["titles"].items():
        inv=title_inv(t)
        pin=record["candidate"]
        known=only(e for e in inv["candidates"].values() if e["commit"]==pin)
        repo=known["folder"]
        blobs=tree(repo,pin)
        assert blobs=={p:info["gitBlob"] for p,info in known["files"].items()}
        assert git(repo,"rev-parse","HEAD").decode().strip()==pin
        assert not git(repo,"status","--porcelain")
        targets[t]=dict(folder=repo,pin=pin,gitBlobs=blobs,slug=inv["slug"])
        rules=root/(t+"-astra-20261226")/"kit/RULES.txt"
        lines=rules.read_text(encoding="utf-8").splitlines()
        targets[t]["ruleLines"]=[i for i,l in enumerate(lines,1)
            if "Every entry also carries a run record" in l or l.strip().startswith("- transcripts_run_record:")]
        targets[t]["ruleSHA256"]=sha(rules.read_bytes())
    for t,phase,repo,r in allrows:
        gate()
        b,c=r["transferBranch"],r["transferCommit"]
        assert heads["refs/heads/"+b]==c
        paths=tree(repo,c)
        inspect_json(repo,paths,inspected,text_grades)
        found=dict(commit=c,localGit=repo,category=t,phase=phase,files=len(paths),
                parents=[k.split()[1] for k in git(repo,"cat-file","-p",c).decode().split("\n\n")[0].splitlines() if k.startswith("parent ")])
        if "dispatch" in r:
            found["session"]=native(r)
            found["task"]=r["task"]
        if t in targets:
            found["candidateFileMatches"]={f:[p for p,oid in paths.items() if oid==blob]
                for f,blob in targets[t]["gitBlobs"].items()}
            if "main.py" in paths:
                found["rootMain"]=paths["main.py"]
        if phase=="preRun":
            archives[t]=legacy(t,(repo,c),title_inv(t))
            archives[t]["gitBlob"]=paths["transcripts.tar.gz"]
        if "transcripts.tar.gz" in paths:
            assert archives[t]["gitBlob"]==paths["transcripts.tar.gz"]
            found["inheritedOrOriginalArchive"]=t
        found["specialPaths"]={}
        for p,oid in paths.items():
            if re.search(r"(?i)(?:^|/)(?:makefun-run\.json|manifest\.json|(?:.*prompt.*|.*session.*|.*transcript.*)|.*\.(?:gz|zip|tar|jsonl|ndjson|enc|bundle))$",p):
                found["specialPaths"][p]=oid
            if re.search("orca.*[.]json$",p):
                found.setdefault("exports",{})[p]=oid
                if oid not in exports:
                    exports[oid]=markers(git(repo,"show",c+":"+p))
            if p.endswith(".jsonl"):
                # On the blind review branch these are measurements, not chat sessions.
                widths=collections.Counter()
                for line in git(repo,"show",c+":"+p).splitlines():
                    row=json.loads(line)
                    assert isinstance(row,list) and isinstance(row[0],int) and row[2] in ("A","B","N")
                    widths[len(row)]+=1
                found.setdefault("measurementRowsByWidth",{})[p]=dict(widths)
        checked[b]=found
    ids=[v["session"]["bridgeAuditRow"] for v in checked.values() if "session" in v]
    assert len(ids)==len(set(ids))==18
    return dict(candidates=targets,legacyArchives=archives,heads=checked,orcaExportsByGitBlob=exports,
                uniqueDotJsonBlobs=len(inspected),parsedJsonBlobs=len(inspected)-len(text_grades),
                plainTextTspGrades=text_grades,locatorSHA256=sha((here/"locators.json").read_bytes()),runId=run,
                bridgeAuditFile="muse-orca-bridge/audit.ndjson",scope="18 title-related dispatches and 6 shared index branches")

if __name__=="__main__":
    print(json.dumps(main(),indent=2,sort_keys=True,ensure_ascii=True))
