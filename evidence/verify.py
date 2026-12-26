"""Read-only check of audited Git objects. --local also checks the private files on the original host."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import tarfile

HERE = Path(__file__).resolve().parent
REPO = HERE.parent


def require(ok, reason):
    if not ok:
        raise SystemExit("Mismatch or missing evidence: " + reason)


def load(key):
    return json.loads((HERE / (key + ".json")).read_bytes())


def git(folder, *args):
    return subprocess.check_output(["git", "--no-optional-locks", "-C", str(folder), *args])


def sha(data):
    return hashlib.sha256(data).hexdigest()


def check_file(path, size, digest, label):
    require(path.is_file() and path.stat().st_size == size, label + " length")
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(65536), b""):
            h.update(chunk)
    require(h.hexdigest() == digest, label + " sha256")


def memory():
    if os.name == "nt":
        import ctypes
        state = (ctypes.c_ulonglong * 8)()
        state[0] = 64
        require(ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(state)), "RAM query")
        if state[2] >> 20 < 1024:
            raise SystemExit("Wait until available RAM reaches 1024 MiB.")


def run(args):
    memory()
    report = load("branches")
    tips = report["tips"]
    commits = [r["commit"] for r in tips.values()]
    rows = git(args.git_dir, "log", "--format=%H %T", *commits).decode().splitlines()
    require(dict(r.split() for r in rows) == report["commitsAndRootTrees"], "commit graph")
    objects = set()
    per_tip = {}
    for key, rec in tips.items():
        entries = {}
        for line in git(args.git_dir, "ls-tree", "-r", rec["commit"]).decode().splitlines():
            attrs, path = line.split("\t")
            entries[path] = attrs.split()[-1]
        require(len(entries) == rec["fileCount"], key)
        for path, oid in rec["selectedFiles"].items():
            require(entries[path] == oid, key + " " + path)
        objects.update(entries.values())
        per_tip[rec["commit"]] = entries

    archives = report["archivesByBlob"]
    views = report["limitedViewsByBlob"]
    for oid, item in archives.items():
        data = git(args.git_dir, "cat-file", "blob", oid)
        require(oid in objects and sha(data) == item["sha256"], oid)
        with tarfile.open(mode="r:gz", fileobj=io.BytesIO(data)) as arc:
            members = [m for m in arc if m.isfile()]
            require(len(members) == len(item["members"]) == 1, oid + " count")
            expected = item["members"][0]
            content = arc.extractfile(members[0]).read()
            require(members[0].name == expected["path"] and sha(content) == expected["sha256"], oid + " member")
            require(len(content.splitlines()) == expected["lines"], oid + " lines")
    for oid, item in views.items():
        data = git(args.git_dir, "cat-file", "blob", oid)
        require(oid in objects and sha(data) == item["sha256"], oid)
        view = json.loads(data)["result"]
        require(view["limited"] and view["orcaSessionId"] == item["orcaSessionId"], oid + " view")
    for case in load("dry-run")["cases"]:
        commit, path = case["originalResult"].split(":", 1)
        data = git(args.git_dir, "show", commit + ":" + path)
        require(data.decode().strip().splitlines()[-1] == case["diagnostic"], case["title"] + " diagnostic")

    sessions = [r for k in ("weightedtile", "gameoflife", "shared") for r in load(k)["sessions"]]
    sealed = [r for r in sessions if r["transferCommit"]]
    require({r["key"] for r in sealed} == set(tips), "closed workers")
    require(len({r["native"]["nativeId"] for r in sessions}) == len(sessions), "unique native ids")
    for row in sealed:
        key = row["key"]
        require(row["transferCommit"] == tips[key]["commit"], key)
        view = row["native"]["matchingLimitedView"]
        if view:
            require(per_tip[row["transferCommit"]][view["path"]] == view["blob"], key + " view")
    print("Git OK", len(tips), "tips,", len(rows), "commits,", len(archives), "legacy archives,", len(views), "limited views")
    if args.local:
        codex = Path(os.environ["CODEX_HOME"]).resolve()
        workspace = args.local.resolve()
        for row in sealed:
            memory()
            n = row["native"]
            path = (codex / n["localPath"].removeprefix("$CODEX_HOME/")).resolve()
            require((codex / "sessions") in path.parents and path.suffix == ".jsonl", row["key"])
            check_file(path, n["bytes"], n["sha256"], row["key"])
        for title, source in load("sources")["titles"].items():
            folder = (workspace / source["localEntry"]).resolve()
            require(workspace in folder.parents, title + " entry path")
            require(git(folder, "rev-parse", "HEAD").decode().strip() == source["commit"], title + " HEAD")
            require(not git(folder, "status", "--porcelain"), title + " clean tree")
            for name, info in source["files"].items():
                require(Path(name).name == name, title + " filename")
                check_file(folder / name, info["bytes"], info["sha256"], title + " " + name)
        print("Local OK", len(sealed), "native fingerprints, 2 entry trees. Unsealed leads skipped.")
    print("These checks do not certify origin, completeness or eligibility.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--git-dir", type=Path, default=REPO, help="Git repository holding the pinned transfer objects")
    parser.add_argument("--local", type=Path, metavar="WORKSPACE", help="also verify local native hashes and pinned entry folders")
    run(parser.parse_args())
