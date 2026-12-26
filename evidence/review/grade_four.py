"""Run the kit's offline process grader against all four recorded source snapshots."""
import os
from pathlib import Path
import shutil
import subprocess as sp
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from measure import BLIND, HERE, gate, json, meta, save, setup, sha

# These are git blobs for the original versions, recorded independently of the timing labels.
blobs = dict(A='87a6be336f3a676351687c14c1b0e50f3032aec8', B='2fc5d59b5f76849e410de7fd444843ee6bae1730',
             C='5f5c1ffdfd60480a035eb38807b5943d1ffca471', D='8a9eb775a0ac22a7b8f8fa2d684b85284dabc839')
license_blob = 'bdcf6360c3ec25e9d5c990781275844cd77debcf'
trees = dict(A='b7b6d6b5f73f2e189202755d184c4b90dbcdc26b', B='3310e5d2bea8838c441c23b3cfc3d275e5371e5e',
             C='025cce7cddd94cd3a0b2898787f71f525e7056cd', D='eed0d37af3c10e2d75963de36720cf1700403c8a')


def git(path, *args):
    return sp.check_output(['git', '-C', path, *args], env=env)


def source(tag):
    # Exact reconstruction for machines without the local build's Git object database.
    a = (BLIND / 'A.py').read_bytes()
    c = (BLIND / 'B.py').read_bytes()
    if tag in 'AC':
        return a if tag == 'A' else c
    if tag == 'B':
        marker = b'def distance(rows, width):'
        return a[:a.index(marker)] + c[c.index(marker):]
    assert tag == 'D'
    return c.replace(b'for _ in range(3):', b'for _ in range(4):', 1)


if __name__ == '__main__':
    kit, scratch, out = map(lambda s: Path(s).resolve(), sys.argv[1:4])
    original = Path(sys.argv[4]).resolve() if len(sys.argv) > 4 else None
    setup(scratch)
    home = scratch / 'isolated'
    home.mkdir(exist_ok=True)
    env = {k:v for k,v in os.environ.items() if k.upper() in {
        'PATH', 'PATHEXT', 'SYSTEMROOT', 'WINDIR', 'COMSPEC', 'NUMBER_OF_PROCESSORS',
        'PROCESSOR_ARCHITECTURE', 'PROGRAMFILES', 'PROGRAMFILES(X86)', 'SYSTEMDRIVE'}}
    env.update(HOME=str(home), USERPROFILE=str(home), CODEX_HOME=str(home / 'codex'),
               APPDATA=str(home / 'appdata'), LOCALAPPDATA=str(home / 'local'),
               TEMP=str(scratch), TMP=str(scratch), TMPDIR=str(scratch), GIT_TERMINAL_PROMPT='0',
               PATH=str(Path(sys.executable).parent) + os.pathsep + env['PATH'],
               NODE_OPTIONS='--v8-pool-size=1', UV_THREADPOOL_SIZE='1')
    assert shutil.which('python3.13', path=env['PATH']) is not None
    results = {}
    for tag in 'ABCD':
        gate()
        record = json.loads((HERE.parent/'build'/f'grade{tag}.json').read_bytes())
        commit = record['bot']['commit']
        bot = scratch / ('grade-bot-' + tag)
        if original:
            sp.run(['git', 'clone', '--quiet', '--local', '--no-checkout', '-c', 'core.autocrlf=false',
                    original, bot], check=True, env=env)
            git(bot, 'checkout', '--quiet', '--detach', commit)
        else:
            bot.mkdir()
            git(bot, 'init', '-q')
            git(bot, 'config', 'core.autocrlf', 'false')
            (bot/'main.py').write_bytes(source(tag))
            # The original grade commits carry a CRLF license, the transfer branch has LF.
            license_data = (HERE.parents[1] / 'LICENSE').read_bytes().replace(b'\r\n', b'\n')
            (bot / 'LICENSE').write_bytes(license_data.replace(b'\n', b'\r\n'))
            git(bot, 'add', 'LICENSE', 'main.py')
            git(bot, '-c', 'user.name=Review', '-c', 'user.email=review@localhost', 'commit', '-q',
                '-m', 'Local replay of verified blobs')
        assert git(bot, 'rev-parse', 'HEAD:main.py').decode().strip() == blobs[tag]
        assert git(bot, 'rev-parse', 'HEAD:LICENSE').decode().strip() == license_blob
        assert git(bot, 'rev-parse', 'HEAD^{tree}').decode().strip() == trees[tag]
        assert (bot / 'main.py').read_bytes() == source(tag)
        assert not git(bot, 'status', '--porcelain')
        assert set(git(bot, 'ls-files').splitlines()) == {b'LICENSE', b'main.py'}
        gate()
        ret = sp.run(['node', 'cli/makefun.mjs', 'grade-local', '--kit', '.', '--bot', str(bot),
                      '--driver', 'process', '--json'], cwd=kit, env=env, stdin=sp.DEVNULL, capture_output=True)
        (scratch/f'raw-{tag}.json').write_bytes(ret.stdout)
        (scratch/f'raw-{tag}.stderr').write_bytes(ret.stderr)
        assert ret.returncode == 0, (tag, ret.stderr[:500], ret.stdout[:500])
        obj = json.loads(ret.stdout)
        assert obj['valid'] and obj['l1']['reproduced'] and not obj['bot']['dirty']
        if original:
            assert obj['bot']['commit'] == commit
            assert obj['bot']['snapshot_sha256'] == record['bot']['snapshot_sha256']
        assert obj['result']['performance']['scores'] == dict(passed=1, score=100, tests_passed=3, tests_total=3)
        assert obj['action_log_sha256'] == record['action_log_sha256']
        results[tag] = dict(original_commit=commit, run_commit=obj['bot']['commit'],
                            sha256=sha(source(tag)), main_blob=blobs[tag], license_blob=license_blob, tree=trees[tag],
                            snapshot=obj['bot']['snapshot_sha256'], raw_sha256=sha(ret.stdout),
                            **{k:obj[k] for k in ('status','driver','valid','l1','mismatches','notes','result',
                                                 'result_sha256','action_log_sha256','examples','breakdown')})
        print(tag, results[tag]['result']['performance'], 'L1', obj['l1']['reproduced'], flush=True)
    save(out/'four.json', dict(meta=meta(), original_commits=bool(original), grades=results))
