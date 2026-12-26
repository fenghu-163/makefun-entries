from common import *
from stats import cold,read
os.chdir(D)
rows=[cold('cold'+str(i)) for i in range(1,9)]
for x in [rows[:4],rows[4:],rows]:
 print('medians',*[st.median(t[i] for t in x) for i in [1,4]],st.median(t[1]-t[4] for t in x),sum(t[1]>t[4] for t in x),sum(t[1]==t[4] for t in x),st.mean(t[2] for t in x),st.mean(t[5] for t in x))
print('ram',min(int(x.split()[-1]) for x in Path('ram.log').read_text().splitlines()))
out=[]
for i,t in enumerate(rows,1):out.append('| '+str(i)+' | '+' | '.join(f'{v:.4f}' for v in t)+' |')
out+=['','## Warm file wall times in ms','','| File | A median | A P90 | C median | C P90 |','|---|---:|---:|---:|---:|']
j=read('finalwarm')
for f in j['warm']['A']:
 out.append('| '+f+' | '+' | '.join(f'{sorted(j["warm"][t][f][1:])[q]:.4f}' for t in 'AC' for q in [10,18])+' |')
out+=['','## Maximum cold wall time by file in ms','','| File | A | C |','|---|---:|---:|']
batches=[read('cold'+str(i)) for i in range(9)]
for f in batches[0]['rounds'][0]['A']:
 out.append('| '+f+' | '+' | '.join('%.4f'%max(r[t][f][1] for j in batches for r in j['rounds']) for t in 'AC')+' |')
Path('tables.md').write_bytes(('\n'.join(out)+'\n').encode())
