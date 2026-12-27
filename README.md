# Exact TSP Tour Blitz, 27 December 2026

**KEEP V2 at `45df0aaee784ab8542f81ceca970091e01ba1212`. STOP promotion of all three trials.** Freeze `687c4963244f418ee133fd211b1a93f9d654c125` and review `b5afd46024a68972ee17ad1a2ebb7f867cfb1438` point to the same clean source. The original working tree is untouched. This branch holds experiments and evidence only.

The official local process driver returned a reproducible 100/100 on 2/2 public files for all four clean commits. Its performance object contains no CPU timing. The sealed ten-file heat and official confidence decision are unavailable. The following local numbers do not establish a ranking.

| Algorithm | Local source commit | main.py bytes | Kit score | Locked answers | Grade start MiB |
|---|---|---:|---:|---:|---:|
| Frozen V2 | 45df0aae | 10,547 | 100 | 625/625 | 1,557 |
| Lanes, packed subset DP | bcac4503 | 11,056 | 100 | 625/625 | 1,621 |
| Exchange, incremental minimum 1-trees | abac4715 | 7,738 | 100 | 625/625 | 1,622 |
| Balance, degree pricing and first-descent incumbent | 3feb4f88 | 9,924 | 100 | 625/625 | 1,702 |

The 63 locked files include the public examples. They use prior independent DP answers, with input and answer hashes rechecked. The 625 values are a regression check, not 625 new independent oracle computations. After the four-way screen, V2 and Lanes each also passed the frozen verifier's 1,780 exhaustive, 936 permutation, 221 forward-DP and 1,157 relabeling comparisons, split and extreme assertions and both public files twice. The other two stopped at the official grade and locked screen to conserve the shared slot.

## Decisive comparison

The local clock reports CPU in 15,625 µs increments. In the four-way fresh-process public heat, net trimmed CPU was 10,416.667 µs for V2 and 0 for all three alternatives, even though Exchange took 6,655.093 µs versus V2's 1,446.759 µs in the repeated solve check. Zero is an artifact of subtracting the common control.

In the separate V2 versus Lanes replay, each row below shows microseconds per set. Warm columns are medians of seven alternating batches. Cold columns use a fresh process per file, one warmup, five timed rounds, trim one at each end, then subtract the median blank. The repeated comparison included only the two finalists.

| Set | Warm CPU V2 | Warm CPU Lanes | Cold net CPU V2 | Cold net CPU Lanes |
|---|---:|---:|---:|---:|
| Two public files | 1,521.018 | 1,521.018 | 0 | −5,208.333 |
| s, 10 synthetic files | 10,135.135 | 10,135.135 | 67,708.333 | 52,083.333 |
| h, 10 synthetic files | 10,135.135 | 10,135.135 | 36,458.333 | 10,416.667 |
| t, 10 synthetic files | 16,304.348 | 16,304.348 | 52,083.333 | 52,083.333 |

Pooling the 32 files **before trimming**, V2's five gross CPU totals were 765625, 750000, 781250, 796875, 750000 µs, Lanes' were 812500, 750000, 640625, 750000, 656250 µs. The median blank was 625000 µs. Net trimmed CPU favors Lanes at 93,750 vs 140,625 µs. It won three rounds, tied one and lost one. A one-sided paired sign test dropping the tie gives 5/16 = 0.3125. On the public subset alone it won three and tied two, p = 1/8. These are local diagnostics. Neither reaches 95% confidence. Pooled net cycles favor V2 at 338,610,281 vs 344,708,517, and net wall times favor V2 at 141,936 vs 152,205 µs. A negative public net time and disagreement between counters make a speed claim unreliable. No timeout occurred across 60 plus 576 launches including blanks. The maximum finalist wall time per file was 54.284 ms.

## Why stop here

Single-pass in-process measurements in milliseconds, kept separate from the timed sets.

| Source | s | h | t | Plane tail | Stress 14 | Stress 15 | Stress 16 |
|---|---:|---:|---:|---:|---:|---:|---:|
| V2 | 10.324 | 10.396 | 16.778 | 91.284 | 622.298 | 665.729 | 691.093 |
| Lanes | 10.338 | 10.547 | 16.698 | 60.732 | 443.865 | 467.462 | 563.839 |
| Exchange | 131.810 | 140.580 | 117.844 | 103.249 | 717.638 | 777.206 | 804.234 |
| Balance | 16.435 | 12.604 | 16.981 | 90.059 | 487.553 | 368.328 | 492.780 |

Lanes is the strongest argument for changing the freeze. Its 509 extra bytes accelerate the rare fallback, with a 28.7% improvement on the 32-graph stress14 batch. The ordinary search is identical. Neither public example benefits from fallback. Balance is smaller and especially good on imbalanced stress graphs, but loses on each ordinary suite. Exchange cuts the source substantially and runs much slower. Keep the original without stacking patches. See [proof review](review.md) and [review prompt and criteria](protocol.md). This was a self-review with anonymized measurement labels. No independent human or agent review took place.

## Reproduction and limits

Windows Python 3.13.16, CPU affinity bit 26, project-local scratch. The server image names Python 3.13.17 and a different Node version. Scripts use the sibling directories in the original workspace. `bench.py` pins the kit manifest, all 15 kit files, solver and oracle inputs. The source commits for the trials are local test snapshots. Their exact main.py bytes are in trials and their hashes are in evidence. Rerun from a fresh copy of this branch in the same sibling layout, with the evidence path set to a fresh folder if retaining the recorded results. In order, pass these arguments to the sibling kit's Python with -E -B.

1. `bench.py grade V Lanes Exchange Balance`
2. `bench.py screen V Lanes Exchange Balance`
3. `timing.py cold public V Lanes Exchange Balance` and `timing.py warm public V Lanes Exchange Balance`
4. `bench.py check V Lanes`
5. `timing.py warm finalist V Lanes` and `timing.py cold finalist V Lanes`

The actual run reused the V2 grade when the coordinator prioritized decisive testing. The remaining three grades, public heat and locked checks ran through compare.py. Only raw scores, checks, timings, RAM and non-personal provenance metadata are retained in evidence. The public and finalist key files differ. RAM rows are local time, operation, available MiB. Initial available RAM 1,849 MiB, minimum observed 948 while idle, slot start 1,680, minimum sampled during grades 1,294, last compute sample 1,658. Heavy work started at or above 1,536 MiB. An initial manifest hash transcription error was corrected before any grade. The wait process was relaunched with a lighter shell. No threshold was lowered.

No payment, entry, submission, wallet operation, transcript modification or bundle creation occurred. Local grades report no transcripts and unpriced cost. The official bundle and eligibility are unresolved.
