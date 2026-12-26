from common import *
s=(P/'entry/main.py').read_text()
a=s
for x in 'ab':
 a=a.replace(f'for c{x}, b{x}, _ in near[{x}]:',f'it_{x} = iter(near[{x}])\n        for c{x}, b{x}, _ in it_{x}:').replace(f'left = mask ^ b{x}\n        for second_{x}, bit, _ in near[{x}]:\n            if bit & left:',f'for second_{x}, bit, _ in it_{x}:\n            if bit & mask:')
b=s.replace('while component != mask:', 'rest = mask ^ component\n            while rest:').replace('& ~component','& rest').replace('component |= bit','rest ^= bit')
c=s.replace('    # Recognize','    if n <= 6:\n        return halfway(d)\n\n    # Recognize')
for k,t in zip('VABC',[s,a,b,c]):
 gate()
 sp.run(['git','clone','-q','-c','core.autocrlf=false',str(P/'entry'),k],check=True)
 assert sha((root/k/'verify.py').read_bytes())=='bd9fdbf366fd8de0c685ada04d22c20b768a8db35aebc6b7ca3d42c466fc9623'
 src(k).write_bytes(t.encode())
 if k!='V':sp.run(['git','-C',k,'-c','user.name=TSP Builder','-c','user.email=tsp-builder@users.noreply.github.com','commit','-am','Trial '+k],check=True)
 print(k,sha(src(k).read_bytes()),sys.version,flush=True)
 home=root/'home'
 for d in [home,home/'local',home/'appdata',home/'codex',root/'scratch']:d.mkdir(exist_ok=True)
 env={i:v for i,v in os.environ.items() if i.upper() in 'PATH PATHEXT SYSTEMROOT WINDIR SYSTEMDRIVE COMSPEC PROCESSOR_ARCHITECTURE PROGRAMFILES PROGRAMFILES(X86)'.split()}
 env.update(HOME=str(home),USERPROFILE=str(home),LOCALAPPDATA=str(home/'local'),APPDATA=str(home/'appdata'),CODEX_HOME=str(home/'codex'),TEMP=str(root/'scratch'),TMP=str(root/'scratch'),UV_THREADPOOL_SIZE='1',NODE_OPTIONS='--v8-pool-size=1',GIT_TERMINAL_PROMPT='0',PATH=str(P/'bin')+os.pathsep+env['PATH'])
 for name,cmd in [('verify',[sys.executable,'-B',root/k/'verify.py',P/'kit/examples']),('grade',['node','cli/makefun.mjs','grade-local','--kit','.','--bot',root/k,'--driver','process','--worktree','--json'])]:
  r=sp.run(cmd,cwd=P/'kit',env=env,capture_output=True,stdin=sp.DEVNULL)
  (E/(k+name+'.log')).write_bytes(r.stdout)
  (E/(k+name+'.err')).write_bytes(r.stderr)
  print(name,r.returncode,r.stderr[:200],flush=True)
  r.check_returncode()
