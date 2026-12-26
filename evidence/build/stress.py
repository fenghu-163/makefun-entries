exec(open('common.py').read())
from statistics import median
from time import process_time_ns,perf_counter_ns
raw={}
for name in ['pairs-0','mixed-0','large-0','loose-0']:
 b,ref=fixed[name];rows=[]
 for j in range(9):
  row={}
  for i in [j%2,1-j%2]:
   gate()
   t=perf_counter_ns();u=process_time_ns()
   for _ in range(30):assert [base,solve][i](b)==ref
   row[i]=[(process_time_ns()-u)/3e7,(perf_counter_ns()-t)/3e7]
  rows.append(row)
 raw[name]=rows
 print(name,[median(x[i][0] for x in rows) for i in range(2)])
t=perf_counter_ns();u=process_time_ns()
for _ in range(180000):
 for key in syn:
  b,ref=fixed[key];assert ref==ref
raw['empty_ms']=[(process_time_ns()-u)/18e10,(perf_counter_ns()-t)/18e10]
save('stress',raw)
