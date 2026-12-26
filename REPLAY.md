# Replaying the anonymous comparison

Use Python 3.13 on 64-bit Windows. The machine used here has 32 logical processors and mask 4096 selected logical processor 12. On another machine set REVIEW_MASK to an allowed single-bit mask. All heavy test steps run sequentially. The replay needs the local official KenKen Cage Blitz kit and a Git repository containing 2fd41ef24e4e5f3953c9ac209fa950088f9f4f41. The branch is transfer-20261227-kenkencage-build in fenghu-163/makefun-entries. No source mapping, prior scores, timing logs or author metadata are needed.

For a numeric audit of the existing observations, run `python analyse.py` in this directory with Python 3.10 or newer. It reads the recorded data and recomputes the summary and both CSVs. To repeat the experiment, copy the five Python scripts to an empty project directory and run these commands there in PowerShell. Use an installed 3.13 runtime with python3.13.exe in the named bin directory for grade-local. The executable must have the same digest as the Python used to run review.py.

```powershell
$py = uv python find 3.13 --no-python-downloads
$kit = 'D:\path\to\official\kit'
$repo = 'D:\path\to\repo-with-build-commit'
$bin = 'D:\path\to\python3.13-bin'
$env:PYTHONDONTWRITEBYTECODE = '1'
& $py -s -P review.py setup $repo $kit
& $py -s -P review.py grade $kit $bin
& $py -s -P oracle.py
& $py -s -P review.py cold
& $py -s -P warm.py
& $py -s -P analyse.py
& $py -s -P crosscheck.py $repo
```

The original sequence was setup, official grade, cold, proof, warm, analysis, crosscheck. The replay above can check the references first. Preserve the output of each trial. Both timing logs require new filenames and refuse to overwrite existing logs. The scripts run the candidates as main.py with the exact shared table inside work/A and work/B. Temporary grader data stays under work/tmp. The host used Python 3.13.16 and Node 24.19.0. Each test run uses ordinary local processes, without the server image or its cgroup clock.

## Scope and file formats

The final crosscheck.py step reads the supplied anonymous timing JSON after the independent measurements. It keeps the original nine single-invocation blocks separate from the additional five-invocation block. It also measures implementation size, corpus overlap and the full transfer-tree size. See evidence/crosscheck.json.

* sources.json records all 63 input blob IDs and SHA-256 digests, the kit manifest checked against all 17 files, and the hash of grader/code-heat.ts checked against SOURCES.sha256. spec.txt retains verbatim lines from the local kit with file and line labels. grade-A.txt and grade-B.txt are direct grade-local stdout. Token checks require one uninterrupted N²-digit string per grid. Repeated cold outputs are separately hashed for byte equality.
* proof.json records the independent arithmetic-table audit, group profiles and [canonical puzzle SHA-256, search nodes] for every occurrence, in input order. Sorting cages and coordinates normalizes presentation order only. Axis transforms and digit permutations remain distinct. The exact-cover matrix gives every cage one choice and each row/digit and column/digit one occurrence. Each arithmetic tuple retains its own matrix row even for duplicate coverage masks. The verifier exhausts the search and checks that the unique result equals the supplied grid after direct Latin and cage checks.
* cold.jsonl rows contain [block, round, arm, file, available MiB before launch, elapsed ns, user ns, kernel ns, cycles, peak working set bytes, peak pagefile bytes, output SHA-256 or null]. N is a fresh pass-only Python process. Every A/B result is checked, including warmups. Elapsed time runs from before Popen through child completion, including interpreter startup, shutdown and local pipe handling. Each child sees only the current input and a separate working directory. GetProcessTimes supplies CPU. QueryProcessCycleTime is an independent diagnostic in cycles. Never convert cycles into CPU milliseconds.
* warm.jsonl rows contain [pair index, group, arm, repeats, available MiB, total CPU ns, elapsed ns, cycles, elapsed ns by file]. Index -1 primes each imported solver. Twelve recorded pairs use all six A/B/N permutations twice and shuffle group order deterministically. Within a timed group the same solver receives every file in sequence 20 times. The solver opens its table on each call. Input bytes are ready before timing. N calls a no-op through the same loop. Last outputs are checked after timing. CPU is time.process_time_ns. Warm elapsed includes per-file clock calls. These hot timings exclude the interpreter, main wrapper, initial source loading and input/output file operations.
* heats.csv contains the gross per-round CPU sums and the net trimmed means. Every block runs one warmup then five main rounds and an extra playoff-like round. The seeds and the full order are retained. Each round shuffles the three arms and runs each arm over all files in sequence. Even blocks cover 30 files and odd blocks the 10 synthetic files. Synthetic results use all 12 blocks. Other collections use all six even blocks. Drop the warmup, subtract one pooled median null CPU sum for the counted rounds in each block, trim one high and one low per arm, then average. Negative readings are preserved. The fifth-round view uses its own five controls. No choice of block depends on the outcome.
* summary.json shows results for both stages and the untrimmed six-round sensitivity. Averaging is across complete paired blocks. Positive A minus B means less time for B. Percentage is the mean difference over mean net A time. A tiny or negative net denominator is unreliable. Each bootstrap interval resamples paired deltas 10,000 times with a fixed seed. The paired sign test omits exact ties. These describe local reproducibility and do not implement make.fun's standings or certify a 95% lead. Wall values are gross throughout. files.csv shows untrimmed file means over all counted observations, with cold null means deducted for CPU and cycles only. Peak columns include warmups. File deltas need not sum to a trimmed block delta.
