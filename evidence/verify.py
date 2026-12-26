"""Run locally in the original project layout. Read only. stdout contains locator metadata."""
import ctypes as C
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import subprocess
from datetime import datetime, timedelta, timezone

if not __debug__:
    raise RuntimeError("Verification requires asserts")
kernel = C.windll.kernel32
assert kernel.SetProcessAffinityMask(C.c_void_p(-1), 8)

def guard():
    m = (C.c_uint64 * 8)()
    m[0] = 64
    assert kernel.GlobalMemoryStatusEx(C.byref(m))
    if m[2] >> 20 < 1536:
        raise SystemExit("Low available memory")

guard()
base = Path(__file__).resolve().parents[3]
inv = ("five-provenance-20261227/repo", "db55bd21c0b07433640c83b08d538f4656c9502d")
kt = ("kt-prov", "ce930f8651365968abb499c05402ddf5ca833cfd")
kn = ("knight-prov/report", "ca184fcaf8d630bb7963a6123d82f5b2e5b2908b")
run = "run_5706b591f0cc"
tz = timezone(timedelta(hours=8))

def git(folder, *args):
    return subprocess.check_output(["git", "-C", base / folder, *args])

def read(src, path):
    return git(src[0], "show", src[1] + ":" + path)

def obj(src, path):
    return json.loads(read(src, path))

def digest(b):
    return hashlib.sha256(b).hexdigest()

def one(rows):
    row, = rows
    return row

def db_time(s):
    # Orca dispatch times use SQLite UTC. Check against absolute timestamps below.
    return datetime.fromisoformat(s).replace(tzinfo=timezone.utc)

dbfile = Path(os.environ["APPDATA"]) / "orca/orchestration.db"
db = sqlite3.connect(dbfile.as_uri() + "?mode=ro", uri=True)
db.execute("PRAGMA query_only=ON")
db.execute("PRAGMA temp_store=MEMORY")
db.row_factory = sqlite3.Row
coord = one(db.execute("""SELECT coordinator_handle,coordinator_pane_key,
    coordinator_orca_session_id, consumer_generation FROM runs WHERE id=?""", (run,)))
assert coord["coordinator_orca_session_id"] is None
null_fields = ("creator_dispatch_id", "creator_orca_session_id", "creator_turn_source",
               "creator_answer_delivery_id", "origin_ref", "for_message_id", "chat_lineage",
               "retry_of_dispatch_id", "follow_up_of_dispatch_id")
route = dict(runId=run, coordinatorHandle=coord["coordinator_handle"],
             coordinatorOrcaSessionId=None, taskParentId=None,
             nullDispatchFields=list(null_fields))
# Narrow reads only. Never export original specs, tool output, conversation or credentials.
def join_dispatch(did, branch, commit):
    d = one(db.execute("""SELECT d.id,d.run_id,d.task_id,d.dispatched_at,d.brief_fetched_at,
            d.creator_handle,d.creator_pane_key,d.assignee_handle,d.status,d.depth,
            t.parent_id,t.created_by_terminal_handle,t.created_by_run_generation,
            t.created_by_pane_key, t.spec, """ + ",".join("d."+k for k in null_fields) +
            """ FROM dispatch_contexts d JOIN tasks t ON t.id=d.task_id AND t.run_id=d.run_id
                WHERE d.id=? AND d.run_id=?""", (did,run)))
    assert d["status"] == "completed" and d["depth"] == 1 and d["parent_id"] is None
    assert all(d[k] is None for k in null_fields)
    assert d["creator_handle"] == d["created_by_terminal_handle"] == coord["coordinator_handle"]
    assert d["creator_pane_key"] == d["created_by_pane_key"] == coord["coordinator_pane_key"]
    assert d["created_by_run_generation"] == coord["consumer_generation"]
    receipt = one(db.execute("""SELECT request_id,receipt FROM mutation_receipts
        WHERE method='orchestration.workerStart' AND json_extract(receipt,'$.dispatchId')=?""", (did,)))
    r = json.loads(receipt["receipt"])
    assert r["taskId"] == d["task_id"] and r["runId"] == r["run"]["id"] == run
    assert r["mutation"]["requestId"] == receipt["request_id"] == r["prompt"]["requestId"]
    assert r["state"] == "ready" and r["stage"] == "input_accepted" and r["turnStart"] == "observed"
    msg = one(db.execute("""SELECT m.id,m.subject,m.body FROM message_dispatch_provenance p
        JOIN messages m ON m.id=p.message_id WHERE p.dispatch_id=? AND p.task_id=?
        AND m.type='worker_done' AND m.run_id=? AND m.from_handle=? AND m.to_handle=?""",
        (did, d["task_id"], run, d["assignee_handle"], "run:"+run)))
    report = msg["subject"] + " " + msg["body"]
    assert branch in report and commit[:10] in report
    instant = db_time(d["dispatched_at"])
    record = dict(dispatch=did, task=d["task_id"], dispatchDb=d["dispatched_at"],
                  shanghai=instant.astimezone(tz).isoformat(), briefFetchedUtc=d["brief_fetched_at"],
                  workerStartRequestId=receipt["request_id"], workerDoneMessage=msg["id"],
                  transferBranch=branch, transferCommit=commit, fullCommitInReport=commit in report)
    return d, record

def native(session, dispatch, d, record, selected):
    name = session["nativeFile"]
    assert Path(name).name == name
    file = Path(os.environ["CODEX_HOME"]) / "sessions" / name[8:18].replace("-", "/") / name
    h = hashlib.sha256()
    messages, calls, replies, first_candidate = [], {}, [], None
    matches = []
    observed = {}
    metadata = 0
    with file.open("rb") as stream:
        for i, raw in enumerate(stream, 1):
            h.update(raw)
            row = json.loads(raw)
            p = row["payload"]
            if i == 1:
                assert row["timestamp"] == session["firstRowUTC"]
            if row["type"] == "session_meta":
                metadata += 1
                assert p["id"] == session["nativeId"] and p["source"] == "cli"
                assert not any(p.get(k) for k in ("parent_thread_id","parent_id","forked_from_id"))
                assert p["base_instructions"]["text"]
            if row["type"] != "response_item":
                continue
            if p.get("role") == "user" and p.get("type") == "message":
                messages.append(i)
                if i == 8:
                    assert b"AGENTS.md instructions" in raw
                if i == 12:
                    assert b"You are a worker started by Orca" in raw
                    assert ("orca orchestration brief --dispatch " + dispatch).encode() in raw
            if p.get("type") in ("function_call","custom_tool_call") and b"orchestration brief" in raw:
                calls[p["call_id"]] = i
            if not first_candidate and p.get("type") in ("function_call_output","custom_tool_call_output") and selected.encode() in raw:
                assert selected in json.dumps(p["output"])
                first_candidate = i
            if p.get("type") in ("function_call_output","custom_tool_call_output") and p["call_id"] in calls:
                if all(d[k].encode() in raw for k in ("id","task_id","assignee_handle")):
                    replies.append([calls[p["call_id"]],i])
                if i <= 30:
                    for part in p["output"]:
                        text = part["text"]
                        if text.startswith("{"):
                            text = json.loads(text)["output"]
                        text = text.replace("\r\n", "\n")
                        if d["spec"] in text:
                            matches.append(i)
                        if len(text) > 100:
                            observed[i] = text
    assert metadata == 1 and h.hexdigest() == session["sha256"] and file.stat().st_size == session["bytes"]
    assert messages == [8,12] and replies, (dispatch,messages,replies)
    record["taskSpecResultLinesThrough30AfterCRLFNormalization"] = matches
    if not matches:
        assert dispatch == "ctx_9c0411592c74"
        # Compare two overlapping windows of an existing task, without exporting messages.
        assert "".join(d["spec"][:830].split()) in "".join(observed[29].split())
        assert d["spec"][700:] in observed[24]
        record["taskSpecPartialMatches"] = {"prefix830IgnoreWhitespace":29,"suffixAfter700":24}
    if 24 in observed and 29 in observed:
        assert "truncated" in observed[19]
        record["firstBriefTruncated"] = True
    if first_candidate:
        record["firstFullCandidateIdInToolOutput"] = first_candidate
    first = datetime.fromisoformat(session["firstRowUTC"].replace("Z","+00:00"))
    fetched = datetime.fromisoformat(record["briefFetchedUtc"].replace("Z","+00:00"))
    assert db_time(d["dispatched_at"]) <= first <= fetched <= db_time(d["dispatched_at"]) + timedelta(minutes=2)
    record.update(nativeId=session["nativeId"], nativeFile=name, sha256=h.hexdigest(),
                  nativeFirstUtc=session["firstRowUTC"], userMessageLines=messages,
                  briefCallAndResultLines=replies[0])

def title_record(title, key, selected, entry):
    guard()
    x = obj(inv, "evidence/"+title+".json")
    candidate = x["candidates"][key]
    assert candidate["commit"] == selected
    raw = x["nativeLocatorsOnly"]
    main = candidate["files"]["main.py"]
    for path, meta in candidate["files"].items():
        assert digest(git(entry,"show",selected+":"+path)) == meta["sha256"]
    copies = [p for p, version in x["anonymousFilesMatchingMain"].items() if version == key]
    build = "tsp-build" if title == "tsp" else title+"-build-20261227/repo"
    assert copies and x["buildCommit"] == raw["build"]["transferSHA"]
    for p in copies:
        assert git(build,"rev-parse",x["buildCommit"]+":"+p).decode().strip() == main["gitBlob"]
    result = dict(slug=x["slug"], candidate=selected, mainBlob=main["gitBlob"],
                  blindFilesAtBuildCommit=copies, nativeSessions={})
    if title == "knight":
        hashes = obj(kn,"evidence/hashes.json")
        assert all(candidate["files"][k] == hashes[k] for k in ("LICENSE","main.py"))
        error = read(kn,"evidence/bundle.err")
        assert selected.encode() in read(kn,"evidence/recheck.out")
        assert read(kn,"evidence/bundle.exit").strip() == b"1"
        assert {i["check"] for i in obj(kn,"evidence/preRun.json") if i["status"]=="fail"} == {
                "thinking_reproduces","thinking_revised","transcripts_run_record"}
    else:
        prefix = "evidence2/"+title
        data = obj(kt,prefix+".json")
        context = obj(kt,prefix+"-context.json")
        assert data["candidate"] == candidate and set(context) == set(raw) == set(data["sessions"])
        assert data["runs"]["bundle"][1] == 1
        error = read(kt,prefix+"-bundle.err")
        if title == "kenkencage":
            assert data["rebuiltAsciiLF"] == candidate["files"]["domains.txt"]["sha256"]
            assert ("B "+selected+" (BN)") in git(build,"show",x["buildCommit"]+":evidence/mapping.txt").decode()
        if title == "tsp":
            err = x["legacyPreRunOnly"]
            b = (base/"tsp-astra-20261226"/err["bundleError"]).read_bytes()
            assert digest(b) == err["bundleErrorSHA256"] and err["sourceCommit"] == selected
            assert all(k in b for k in (b"You are a worker",b"no system prompt",b"no instruction file"))
            result["earlierSingleSessionErrorSHA256"] = digest(b)
    assert b"--prompt-file" in error and b"--prompt-origin other" in error
    result["promptErrorSHA256"] = digest(error)
    for role,v in raw.items():
        did = one(v["workerBriefDispatchIds"])
        assert v["orcaRun"] == run
        if title == "knight":
            assert (v["bytes"],v["sha256"],v["transferSHA"]) == tuple(hashes[role][k] for k in ("bytes","sha256","transfer"))
            assert digest((base/"knight-prov/sessions"/v["nativeFile"]).read_bytes()) == v["sha256"]
        else:
            assert data["sessions"][role][:2] == [v["nativeId"], v["sha256"]]
            assert context[role]["dispatch"] == [did] and context[role]["run"] == run
            assert context[role]["file"] == v["nativeFile"] and context[role]["parent"] is None
        date = "20261226" if role == "preRun" else "20261227"
        branch = f"transfer-{date}-{title}-{role.lower()}"
        d, row = join_dispatch(did,branch,v["transferSHA"])
        assert row["fullCommitInReport"]
        native(v,did,d,row,selected)
        result["nativeSessions"][role] = row
    return result

titles = {
    "kenkencage": title_record("kenkencage","blindB","5dbb7e493063e9f7e5fa08bb61a157bfbe792e64","kt-local/kenkencage"),
    "tsp": title_record("tsp","fixplan","45df0aaee784ab8542f81ceca970091e01ba1212","kt-local/tsp"),
    "knight": title_record("knight","fixplan","2cfb95d6cd6a8dddd9660b4050ac78ad23835ddc","knight-prov/entry")
}
rows = [r for title in titles.values() for r in title["nativeSessions"].values()]
assert len(rows) == 14 and all(len(set(r[k] for r in rows)) == len(rows)
    for k in ("dispatch","task","workerStartRequestId","workerDoneMessage","nativeId","transferCommit"))
reviews = [join_dispatch(*args)[1] for args in [
    ("ctx_0daeaaa83fbe","transfer-20261227-kenken-tsp-prov","992927a9b1c0384079d43a7a90fdd93f7bd42a8b"),
    ("ctx_288e1539bcd1","transfer-20261227-kenken-tsp-prov2",kt[1]),
    ("ctx_8f43bcb99d6c","transfer-20261227-knight-prov",kn[1])]]
db.close()
print(json.dumps(dict(inventoryCommit=inv[1], commonRoute=route, titles=titles,
                      laterProvenanceChecks=reviews), indent=2, sort_keys=True))
