from pathlib import Path
import json,subprocess
from statistics import median
read=lambda f:Path(f).read_text(encoding='utf8')
text=read('intro.md')+'''
|Change|V2 CPU|Trial CPU|V2 wall|Trial wall|Paired gain|Wins|
|---|---:|---:|---:|---:|---:|---:|
'''
for n in ['A','B','C','AB']:
 rows=json.loads(read('warm'+n+'.json'))
 gains=[1-r[n][0]/r['V'][0] for r in rows]
 text+='|'+n+'|'+''.join('%.3f|'%median(r[k][j] for r in rows) for j in range(2) for k in ['V',n])+'%.3f%%|%d/8|\n'%(100*median(gains),sum(x>0 for x in gains))
text+='''
Only A cleared both 7 wins and 2% median gain. Reject B, C and AB. On the held suite A won 6/6 wall comparisons, median gain 2.424%, including one very noisy pair. No priority group median regressed over 5%.

### Cold decision

**Keep V2 at 418984a9338689f64f93752d1ae0a12ef27a5adf.** The first original-suite heat tied at 255208 us after eight rounds and A lost the five-round comparison by 5208 us. A tie fails the requirement for a gain in both eight-round heats even if the reverse-order retest improves. Reverse heat gained 2.604 ms. Average eight-round saving 1.302 ms is below 15.625 ms and five-round savings average zero. All 84 route checks passed per solver. No extra mechanisms retained. A is available for blind review only. Root main.py SHA256 939c10252d96aecb125dc56c881faeca41b7530c3f505e50fc3197f4d7a754df.

Below, 0 is V2, 1 is A, 2 is empty. CPU arrays in ms start with warmup, followed by eight timed suites. Qualification is the mean of two separate total walls in ms. Peak is working set bytes. Worst records are round, case, index, wall ms, CPU ms, bytes. Subtract the empty median from suite totals before trimming one high and low. Ratio uses raw CPU and wall adjusted by empty startup overhead. CPU resolution 15.625 ms. Each file ran in a fresh process, with stdin closed, independent expected bytes and a fresh output directory. orig1 reverses the schedule. held0 uses all 33 cases.

```
'''+subprocess.check_output([__import__('sys').executable,'stats.py','coldorig0.json','coldorig1.json','coldheld0.json']).decode().replace('\r','')+'''```

### Local grades and provenance

All 15 kit files matched SHA256 and size. Both clean commits scored 100/100, 2/2, valid, passed, reproduced, no timeout. Public examples also passed under original and opaque names. V2 result_sha256 74b43a435d21012bf928c0e945fecebd7e7a7d6cec0e8de8190e0ae7aae65150. A local commit a848ed3759b77f7ecfebc288e9125a6c9f8abf3a, result_sha256 838f118e69dfa5995c0789c261a49ddffe6c25ced3882d3bf8ae95de98d167d5. The local entry has only LICENSE, main.py and verify.py. No prize eligibility established.

Initial available RAM 3642 MiB. Remaining phase readings in evidence/build/ram.txt (MiB). Single-core serial runs. Windows checkout CRLF was normalized back to the original Git bytes before testing. Reproduction commands from the local construction directory, using python3.13 for each script, project scratch for TMP and TEMP, and the pre-run bin on PATH:

```
make.py
-P -s verify.py V.py A.py B.py C.py AB.py
check.py
hold.py
warm.py
series.py
heldbench.py A
grade.py
cold.py orig
cold.py held
cold.py orig reverse
routes.py
```

Warm screening and series used affinity mask 1 before changing warm.py to mask 64 for later tests. The local base and entry directories used for timing were separate clean clones containing V2 and A respectively. Scripts and samples are external to the solver. Blind reviewers should receive only evidence/blind. No self-review performed.

The unedited Orca JSON view was captured before completion. It is partial and cannot establish full provenance. Inherited transcripts.tar.gz is untouched. Missing run record, original Martin prompt and parent chain remain unresolved. Only the main chat may resolve these and handle an official bundle with real prompt origin other and verbatim source. No official bundle created here.

---

'''
p=Path('repo/REPORT.md')
p.write_bytes(text.encode()+subprocess.check_output(['git','-C','repo','show','HEAD:REPORT.md']))
