from check import *
gate()
s=Path('prep.py').read_text()
exec("for k,t in [('Final',src('V').read_text())]:\n"+s[s.index(' gate()'):].replace("if k!='V':","if False:"))
assert not sp.check_output(['git','-C','Final','status','--porcelain'])
for name,(data,ans) in files.items():assert load('Final')['solve'](data)==ans
print('clean replay',len(files),sum(x.stat().st_size for x in (root/'Final').glob('*') if x.is_file()))
