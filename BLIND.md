# Knight blind review — KEEP A

Retain anonymous **A**. Both programs passed the exact checks. B saved 2.686 ms in the hot ten-file comparison, then cost 3.906 ms more in the five-round cold comparison and 4.557 ms more after three additional rounds. The data do not establish a stable gain above 3% for B. They also do not prove A is faster on the official machine.

Reviewed build `6cbc1273b1236cbc6dd375f96a8a23188b78e2e7`. The [measurement plan](evidence/review/PROTOCOL.md) was committed at `34d6e0e` before timing. The dispatch disclosed the prior recommendation. I used the anonymous files without reading the build report or inspecting author identity. After the A/B decision I checked the source hashes. **A equals the build's main.py and historical version A. Anonymous B equals historical C.** Historical versions B and D are separate programs. This branch adds review evidence only. Its inherited material already exceeds the 1 MiB entry limit. Do not enter this transfer branch.

## Measurements

All CPU times below are net milliseconds per suite, **A / B**. Gain is 100 × (1 − B/A), so a negative gain means B used more CPU. Cold five and cold eight use the same first five rounds. The wall column is the gain in mean elapsed time over two separate full file passes. Groups overlap.

| Group | Boards | Hot CPU | Gain | Cold five CPU | Gain | Cold eight CPU | Gain | Wall gain |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Primary 10 | 379 | 45.003 / 42.318 | +5.97% | 69.010 / 72.917 | −5.66% | 71.289 / 75.846 | −6.39% | −5.60% |
| Original hot 12 | 444 | 53.060 / 50.374 | +5.06% | 83.333 / 84.635 | −1.56% | 89.844 / 90.820 | −1.09% | +3.28% |
| Locked 15 | 550 | 60.384 / 56.803 | +5.93% | 87.240 / 96.354 | −10.45% | 101.237 / 106.771 | −5.47% | +0.69% |
| Public 3 | 81 | 2.523 / 2.197 | +12.90% | 7.813 / 11.719 | −50.00% | 11.719 / 14.974 | −27.78% | +4.34% |
| Synthetic locked 12 | 469 | 57.861 / 54.606 | +5.63% | 83.333 / 84.635 | −1.56% | 93.424 / 95.703 | −2.44% | −0.09% |
| Extra probes 8 | 257 | 7.406 / 7.406 | 0.00% | 34.505 / 22.135 | +35.85% | 31.576 / 28.971 | +8.25% | +8.59% |
| All 23 | 807 | 67.790 / 64.209 | +5.28% | 124.349 / 116.536 | +6.28% | 132.813 / 133.464 | −0.49% | +3.32% |

The primary group matches the supplied cold files, including practice, blocked, long, tree, open, thin, unreachable, density, mixed and short. The original hot group drops density, mixed and short from the 15 locked files. The eight additional probes are single and target0 through target60. The full set includes all of them, even the one-board probe. The 500,000-cell max file exceeds the kit's approximate 340,000-cell hidden sizing while meeting the input bounds. No local population has a known hidden weight.

* **Stability.** B won 10/12 hot pairs but only 3/8 five-round heats with one tie, then 2/8 extended heats on the primary group. Five-round gains in the first and second four heats were −10.17% and 0.00%. Eight-round gains were −11.11% and −0.98%. The primary two-pass wall totals averaged 334.183 / 352.900 ms. Across all 23 files the first and second five-round blocks gave −2.38% and +13.08%. Taking only the favorable block or adding the extra probes to the five-round test changes the apparent winner.
* **Uncertainty.** Local paired bootstrap ranges at 95% for the primary gain were +1.46% to +9.68% hot, −29.73% to +16.67% cold five, and −23.44% to +10.68% cold eight. These are descriptive resamples of 12 pairs or eight heats with 10,000 draws. Only the official environment can establish its one-sided comparison. The shared Windows host had other activity during timing, including a process on a different CPU. No heat was replaced.
* **Earlier measurements.** I recomputed the supplied raw scores separately. Their seven hot pairs average +4.42% gross on 12 files. Their pilot gives B +30.77% cold. Their eight later five-round heats average 66.406 / 61.198 ms, +7.84%, with four B wins, one tie and three A wins. Individual gains range from −70.00% to +68.75%. The old aggregate favors B and did not replicate here. Pooling it with this run would hide the disagreement.
* **Local gains.** B probes both endpoints on every padded board larger than 1,000 cells, goal first. A probes only very sparse boards. On unreachable, hot CPU fell from 3.092 to 1.628 ms. Mixed saved another 0.651 ms. Omitting only unreachable in a diagnostic dropped the primary hot gain to 2.91%. The most time-consuming file, tree, went from 18.311 to 18.392 ms hot CPU and 18.157 to 18.518 ms hot wall. No single-file omission made the primary cold aggregate favor B. [All file deltas, every heat and every omission](evidence/review/FILES.md) include negative net readings.
* **Worst cases.** Tree also had the highest median cold wall at 48.849 / 48.618 ms. The largest individual wall observations were 81.562 ms for A on tree and 97.603 ms for B on practice. Peak child working sets were 14,598,144 / 14,475,264 bytes (13.92 / 13.80 MiB), both on tree. These maxima include warmup and the separate grade passes. The minimum available host memory sampled by the cold driver was 2,045 MiB.

## Correctness and complexity

The [independent oracle](evidence/review/oracle.py) used ordinary (row, column) BFS from S with explicit bounds. All 23 files round-tripped the grammar exactly. All 30 locked byte hashes and public input/reference bytes matched. Across 4,423,529 cells, 557 boards were reachable, 250 were unreachable, and the longest shortest path was 1,938 jumps.

| Check | A | B |
|---|---:|---:|
| Supplied boards against independent BFS | 807/807 | 807/807 |
| Full file passes, exact bytes | 46/46 | 46/46 |
| Exhaustive 3×3 layouts | 9,216/9,216 | 9,216/9,216 |
| New threshold, isolated-end and reversed boards | 1,400/1,400 | 1,400/1,400 |
| Additional forced corridor calls in both directions, pruning on/off | 8,828/8,828 | 8,828/8,828 |
| Pinned verification suite replay | 21,580/21,580 | 21,580/21,580 |
| Pinned forced paths on 13,620 boards | 68,100/68,100 | 68,100/68,100 |
| Timed hot file answers including all repetitions | 4,416/4,416 | 4,416/4,416 |
| Fresh file processes across eight heats including warmups | 1,656/1,656 | 1,656/1,656 |

Counts overlap. The historical forced suite comprises 7,224 reachable and 6,396 unreachable boards with five calls each. The replay adapter forces the bit-plane path in memory and leaves the solver files intact. All expected file bytes came from the independently rechecked answer strings. Checks occurred outside measured solve blocks.

A and B both have 188 lines, 7,042 / 6,897 bytes, and only import os. The diff is 22 insertions and 22 deletions. B also avoids a second label test when the first degree-two destination is unseen. A queued non-root vertex has a labeled parent, so at most one of two exits can be unseen. The root mask uses the general loop. Reversing endpoints preserves distance and rejecting an isolated one is safe on this undirected graph. B adds work on non-isolated large boards but no new data structure or asymptotic cost. I found no material complexity bloat or exactness failure. The decision rests on the unstable speed gain.

## Official kit and replay

The [kit verification](evidence/review/kit.json) includes **verbatim** numbered competition.yaml lines, including ranking and eligibility. I verified all 17 kit-listed files and 250 harness archive sources against their manifests. Bundle ID `c002703955de7a163a1ee75671bd49b3063257930d28678538fcbae7bef8295d`. The entry deadline is 2026-12-28 04:00 UTC (12:00 China time). The kit lists $1.40 and at most five submissions per entrant per UTC day.

The binding file rule supersedes the introductory stdin description. Python 3.13 runs `python3 -P -s /bot/main.py`, standard library only, one input file and matching output file, with no network. Each of 1–50 boards has dimensions 3–100, exactly one S and G, legal knight landings and LF rows. Output is the exact minimum or −1 on its own line. The kit uses lines mode. The review required byte equality as well. Runs must repeat identically and stay within 2 s wall per file including startup, 1 CPU, 1,024 MB and 64 processes. The source-only cap is 1,048,576 bytes.

Passing all ten hidden files is mandatory. The top 15 by mean two-run wall time qualify, with cutoff ties and a separate house seat. Ranking subtracts the heat median null CPU from every measured suite and trims one high and one low value after one warmup and five measured rounds. Five paid places plus two get three more rounds. A later receipt needs a one-sided 95% improvement. The wall/CPU guard uses 1.15 times the eligible reference ratio. The supplied harness disables final heat amplification. No hidden files, house comparison or container timings were available.

All four [original commits](evidence/review/four.json) independently passed the kit's `grade-local --driver process`, **100/100, 3/3 files, 81 boards each, L1 reproduced**. The public points were 34 + 33 + 33. The original snapshot, action log and result hashes match the archived records. I also graded [reconstructed source trees](evidence/review/reconstructed.json) from this branch alone. The four Git tree IDs, action logs and result hashes match. Fresh commits have different commit and kit snapshot IDs. The replay restores the original CRLF license bytes and validates the blob and tree IDs. The local runtime was Windows 11, CPython 3.13.16 and Node 24.19.0. The kit reports Python 3.13.17 in its pinned image and Node 26.13.1 for its grader. A local process grade cannot certify the hidden or server result.

## Reproduction

See [raw and summarized measurements](evidence/review/analysis.json), [direct scorer runs](evidence/review/grades.json), [oracle counts](evidence/review/oracle.json), [hot blocks](evidence/review/hot.json) and heat1.json through heat8.json in the same directory. Raw order is the order run. The independent Windows driver pins logical CPU 26 on this 32-thread Ryzen 9 7940HX, checks available memory before new work, and uses project-local scratch. Fresh processes include Python start and file I/O with closed stdin. They inherit affinity. GetProcessTimes counts user plus kernel time. It returned only multiples of 15.625 ms, including zeros. Process peak working set is measured with GetProcessMemoryInfo. Warm solve uses process_time_ns, twelve alternating pairs of 16 calls per file after warmup, and the median empty-loop baseline. For each cold heat, program order is shuffled per round with a fixed seed. Files run once each per program. Net CPU is calculated at the suite level and averaged across all heats. Negative measurements are preserved.

From this repository root with LF source checkout, run `python -B evidence/review/analyze.py` to regenerate the tables from committed measurements. To rerun locally, use a fresh project subdirectory and the unpacked matching kit. This PowerShell example uses the original project paths, a Python executable named python3.13.exe on PATH for the kit, Git and Node. Set REVIEW_CPU to an available logical CPU if 26 is absent.

```powershell
$py = (Resolve-Path ../../knight-astra-20261226/bin/python3.13.exe).Path
$kit = (Resolve-Path ../../knight-astra-20261226/kit).Path
$toolsDir = 'evidence/review'
$work = Join-Path (Get-Location) ('replay-' + [guid]::NewGuid().ToString('N'))
$out = New-Item -ItemType Directory -Path (Join-Path $work 'results')
& $py -B -P -s "$toolsDir/oracle.py" $kit $work $out.FullName
foreach ($mode in 'grade','hot','cold') {
    & $py -B -P -s "$toolsDir/measure.py" $mode $kit $work $out.FullName
    if ($LASTEXITCODE) { throw $mode }
}
& $py -B -P -s "$toolsDir/grade_four.py" $kit $work $out.FullName
& $py -B -P -s "$toolsDir/analyze.py" $out.FullName
```

For the original historical commits, pass the local historical entry Git repository as the fourth argument to grade_four.py in a new scratch directory. The default reconstructs only the recorded trees and checks the object IDs before grading. No code changes, registration, payment, submission or bundle operations were performed on the entry.

## Session scope

[evidence/blind-orca.json](evidence/blind-orca.json) is the exact stdout of this review session's Orca `agent read --limit 100 --json` export. Orca reports `limited: true`. It is a partial live transcript with tool names and does not include subsequent publication or completion. The inherited transcript archive is unchanged. This review export cannot stand in for complete original build sessions or the official submission bundle. The main chat retains the original wording and official bundle step.
