"""Local-only kit runner, CPU affinity and scratch space for the pre-run."""
import os
from pathlib import Path
import sys
import subprocess


def pin():
    if os.name == 'nt':
        from ctypes import WinDLL, c_size_t, byref, c_void_p
        k = WinDLL('kernel32', use_last_error=True)
        cpu = c_size_t()
        total = c_size_t()
        process = c_void_p(-1)
        assert k.GetProcessAffinityMask(process, byref(cpu), byref(total))
        bits = [i for i in range(64) if (cpu.value >> i) & 1]
        assert k.SetProcessAffinityMask(process, c_size_t(1 << bits[len(bits)//2]))
    else:
        os.sched_setaffinity(0, {min(os.sched_getaffinity(0))})


if __name__ == '__main__':
    pin()
    path = Path.cwd()
    home = path / 'sandbox-home'
    env = {k:v for k,v in os.environ.items() if k.upper() in (
        'PATH', 'PATHEXT', 'SYSTEMROOT', 'WINDIR', 'SYSTEMDRIVE', 'COMSPEC',
        'PROCESSOR_ARCHITECTURE', 'PROGRAMFILES', 'PROGRAMFILES(X86)')}
    env.update(HOME=str(home), USERPROFILE=str(home), LOCALAPPDATA=str(home/'local'),
               APPDATA=str(home/'appdata'), CODEX_HOME=str(home/'codex'), TEMP=str(path/'scratch'),
               TMP=str(path/'scratch'), UV_THREADPOOL_SIZE='1', NODE_OPTIONS='--v8-pool-size=1',
               GIT_TERMINAL_PROMPT='0', PATH=str(path/'bin') + os.pathsep + env['PATH'])
    name, *args = sys.argv[1:]
    assert args[0] in ('bundle', 'check', 'grade-local', 'requirements', '--help')
    p = subprocess.run(['node', 'cli/makefun.mjs', *args], env=env, cwd='kit', capture_output=True,
                       stdin=subprocess.DEVNULL)
    Path(name + '.json').write_bytes(p.stdout)
    Path(name + '.err').write_bytes(p.stderr)
    print('status', p.returncode, 'stdout',len(p.stdout), 'stderr',len(p.stderr))
    print(p.stderr.decode(errors='replace')[:400])
    sys.exit(p.returncode)
