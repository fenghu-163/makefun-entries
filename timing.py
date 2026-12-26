import os,sys,subprocess,time,random,ctypes as c,csv
from pathlib import Path
root=Path.cwd()
local=root/'local'
work=local/'timing'
work.mkdir(exist_ok=True)
(work/'empty.py').write_text('pass\n')
kernel=c.windll.kernel32
assert kernel.SetProcessAffinityMask(c.c_void_p(-1),1)
public=sorted(local.glob('*/examples/input/*.in'))

def run(v,p):
    key=p.stem
    inp=work/key
    inp.mkdir(exist_ok=True)
    if not (inp/'odd.case.in').exists():
        (inp/'odd.case.in').write_bytes(p.read_bytes())
    ref=(p.parents[1]/'reference'/p.with_suffix('.out').name if p in public else p.with_suffix('.out')).read_bytes()
    out=work/'output'
    out.mkdir(exist_ok=True)
    assert not list(out.iterdir())
    env=dict(os.environ,MAKEFUN_INPUT_DIR=str(inp),MAKEFUN_OUTPUT_DIR=str(out))
    script=work/'empty.py' if v=='N' else root/v/'main.py'
    start=time.perf_counter()
    proc=subprocess.Popen([sys.executable,'-P','-s',str(script)],cwd=work,env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
    logs=proc.communicate()
    wall=time.perf_counter()-start
    assert not proc.returncode and logs==(b'',b'')
    handle=c.c_void_p(int(proc._handle))
    times=[c.c_ulonglong() for _ in range(4)]
    assert kernel.GetProcessTimes(handle,*map(c.byref,times))
    mem=(c.c_size_t*10)()
    assert c.windll.psapi.GetProcessMemoryInfo(handle,c.byref(mem),c.sizeof(mem))
    if v!='N':
        result=out/'odd.case.out'
        assert list(out.iterdir())==[result] and result.read_bytes()==ref
        result.unlink()
    writer.writerow([seed,i,v,key,sum(t.value for t in times[2:])/10000,round(wall*1000,3),mem[1]//1024])
    f.flush()

if __name__ == '__main__':
    repeat=int(sys.argv[1]) if len(sys.argv)>1 else 1
    with open('raw.csv' if repeat==1 else 'paired.csv','w',newline='') as f:
        writer=csv.writer(f)
        writer.writerow(['seed','pair','variant','case','cpu_ms','wall_ms','peak_KiB'])
        seed=0
        for i in range(2):
            for v in 'AB':
                for p in public:
                    run(v,p)
        for seed in (6122702,6122703):
            rng=random.Random(seed)
            files=public[2:]+sorted(local.glob(f'{seed}-*.in'))
            assert len(files)==12
            order=['AB','BA']*3
            rng.shuffle(order)
            for i,pair in enumerate(['AB']+order):
                rng.shuffle(files)
                for v in pair+'N':
                    for p in files*repeat:
                        run(v,p)
