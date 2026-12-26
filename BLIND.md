# Exact TSP Tour Blitz · blind review

**KEEP B in pair 1, KEEP A in pairs 2 and 3.** Here A means the left file X and B the right file Y in each supplied pair. The three choices are byte-identical. Keep the common implementation `1Y = 2X = 3X`. It matches `main.py` in build `2a2607ce55dcdc8e6c15cc9958ac96d8ccc5181c` (SHA-256 `71f13f00c2ba7c4ff3328b70e6883cc2e3a22fcb7b16f397ecd4bbe65112b10f`). No solver was changed.

## Decision

No challenger clears a stable 3% reduction in net CPU on both fresh-process and repeated in-process work. Each lost at least one complete cold heat. The three changes are small, so this decision relies on the unstable gains. It does not establish that the selected code is faster on the hidden pack.

The primary set is **all 51 files** named in the anonymous cold records, including `mix0`. Positive gains mean the challenger consumed less CPU than the common implementation, calculated as 100 × (common − challenger) / common. Absolute times are milliseconds for one whole set after subtracting the control.

| Code | Verdict by position | Warm net ms | Warm gain | Cold net ms | Cold gain | Cold gain in each heat |
|---|---|---:|---:|---:|---:|---|
| 1Y = 2X = 3X | KEEP B / A / A | 193.675 | — | 498.264 | — | — |
| 1X | Drop A from pair 1 | 189.693 | +2.056% | 491.319 | +1.394% | −6.316%, +3.191%, +7.143% |
| 2Y | Drop B from pair 2 | 191.210 | +1.273% | 479.167 | +3.833% | −1.053%, 0%, +12.245% |
| 3Y | Drop B from pair 3 | 193.257 | +0.216% | 510.417 | −2.439% | −9.474%, −5.319%, +7.143% |

The two warm block gains were +2.225% and +1.884% for 1X, +2.541% and −0.026% for 2Y, +1.009% and −0.596% for 3Y. Across 15 paired cold rounds on all 51 files, challengers won/tied/lost 9/1/5, 9/0/6 and 7/0/8. Their one-sided sign-test tails were 0.212, 0.304 and 0.696. The apparent 3.833% win for 2Y comes from one heat. The 15.625 ms CPU tick makes small cold differences particularly noisy.

### Sensitivity to file selection

Each cell gives warm / cold net CPU gain in percent. The first two supplied suites and the new holdout each have ten files and 95 graphs. The primary set also includes the public examples, individual stressors, multi-graph diagnostics and the mixed file. The new worst-case batches are deliberately separate because each one spends most of its time in fallback DP.

| Set | 1X | 2Y | 3Y |
|---|---:|---:|---:|
| Supplied s + h | +1.830 / −3.636 | −0.037 / −9.091 | +0.601 / −25.455 |
| Fresh t | +3.785 / −14.705 | +0.199 / +11.765 | +0.996 / −2.940 |
| All three ten-file suites | +2.683 / −10.465 | +0.066 / 0.000 | +0.773 / −13.954 |
| Original 50 before mix0 | +2.039 / +1.799 | +1.337 / +3.957 | +0.232 / −0.719 |
| All 51 plus holdout | +2.183 / −1.254 | +1.194 / +4.702 | +0.273 / −2.194 |
| Three additional stress files | −0.538 / 0.000 | +0.538 / −1.600 | −0.806 / −1.600 |

The held-out warm improvement for 1X misses the target on the full set and reverses on cold t. Across the 64 individual files, mean CPU was worse for 1X, 2Y and 3Y on 19, 26 and 24 warm files, and 26, 24 and 21 cold files. These counts include small differences below a tick per invocation. No negative reading was excluded.

## Correctness and limits

- I read the anonymous sources at the specified commit, deduplicated exact byte matches and used the stored matrices as input. I recomputed all **434** values across 50 files (415 distinct matrices) with a separate full Held–Karp DP before comparing any solver. A separate exhaustive permutation check agreed on all 125 originals of size at most eight. Both public inputs and outputs matched the kit byte for byte.
- I added ten files (95 graphs, 48 also brute-forced) with the stated size pattern and three 32-graph stress files (96 graphs). The latter have two uneven groups with expensive within-group distances plus 0–99 noise. All four implementations passed all **625** DP comparisons twice. These are synthetic tests, with no claim to reproduce the organizer's seeded search for hard graphs.
- I reconstructed the extra shuffled, relabelled and constant-edge-offset batches with seed 93, including `mix0`. All 91 input/answer hash pairs agreed with the supplied hashes. All four passed the 41 transformed batches (1,289 values each, including repeats). Those values are derived checks, not 1,289 more independent DP cases.
- In separate, untimed tests, the trace hook raised one search overflow at the first visit in each of the 36 designated graphs. Each implementation entered `halfway` exactly once per graph and returned the exact value. On the original 434, the common code naturally used that path only on `plane` and one graph in `edge`. All 96 additional stress graphs reached it naturally. The small-graph shortcut in 3Y accounts for 57 more calls across the 625.
- The kit verified all 15 manifest entries. Each distinct source earned **100/100**, both public files passed, and the local grader reproduced each result byte for byte. The scorer ran with no transcript bundle. This verifies public answers only. Transcript eligibility, hidden success, qualification for the top 12 and final rank are open.

### Time and memory

All 4,428 candidate processes in the main cold experiment wrote the expected bytes and finished under their file caps. Another 1,107 launches measured the null control. Peak working sets come from Windows process counters after exit. The 25-launch smoke check is retained separately and never enters the estimates.

| Code | Worst original 51, ms | Slowest stress file, ms | Closest to a cap, stress14 | Peak working set, MiB |
|---|---:|---:|---:|---:|
| 1Y | plane 167.104 | stress15 813.654 | 86.82% | 20.273 |
| 1X | plane 181.781 | stress16 749.847 | 87.57% | 20.301 |
| 2Y | plane 305.674 | stress16 791.799 | 89.37% | 20.277 |
| 3Y | plane 188.088 | stress16 765.644 | 86.61% | 20.406 |

All four peak working sets occurred on `plane`. The most demanding 14-city stress batch left the selected implementation about 105 ms under 800 ms on this host. This is a real wall-time risk on a slower host. The DP fallback bounds the search per graph, with exponential work still possible across a long file.

### Review of the changes

| Pair | Alternative to the common code | Size | Exactness review |
|---|---|---:|---|
| 1 | 1X resumes two iterators | 10,543 B / 308 lines | After the first remaining vertex is found, the suffix still contains all other remaining choices. Two iterator lifetimes replace two mask exclusions. |
| 2 | 2Y tracks the unvisited side of Prim's cut | 10,559 B / 309 lines | The border XOR identifies edges crossing the component. Intersecting a chosen edge with the remaining subset picks the same one new vertex. |
| 3 | 3Y sends sizes 5 and 6 directly to subset DP | 10,589 B / 311 lines | The two partial paths share one end and partition every other nonzero vertex. Symmetry allows reversing one path. This adds a special case before the structural shortcuts. |

The common code is 10,547 bytes and 308 lines. All implementations read and write the specified files, use only the standard library, and have the same worst-case order of growth. The tree shortcut verifies each leaf relation. Vertex prices cancel around a closed tour, as every city has degree two. The unseen part of a completion spans the remaining cities and needs two end attachments. Charging only unavoidable cut crossings gives a lower bound. Reversing endpoints preserves completion costs, and identical unvisited twins can trade labels. No difference in optimal cost, input handling or determinism appeared.

## Method and reproduction

All evidence paths below are relative to [evidence/review](evidence/review/). The official text used is preserved verbatim in [rules-excerpts.txt](evidence/review/rules-excerpts.txt), lines 1–69 and 103–109 of the local kit's `RULES.txt`. See [kit.json](evidence/review/kit.json) for hashes, and the kit's `competition.yaml` lines 130 and 133 for confidence, the wall/CPU safeguard and qualification. The deadline is 2026-12-28 05:00 UTC (13:00 China time). Source-only, 1 MiB, one CPU, 1024 MB, 64 processes, no network, file caps of 800/1000/1900 ms for maximum N ≤14/15/16, two byte-identical outputs and all tests passing apply. The transfer branch includes review data and is unsuitable as an entry.

- Local environment was Windows, Ryzen 9 7940HX, logical CPU 18, CPython 3.13.16 with `-P -s`, Node v24.19.0. The kit specifies Python 3.13.17 and grader Node v26.13.1. These measurements do not use the official container, hidden files, baseline, seeded order, or playoff. Local null is `pass` in a fresh interpreter, a proxy for the house control. The host's process CPU tick is 15.625 ms.
- Cold runs start a fresh process per file, with a new output directory, checked bytes and user plus kernel CPU via `GetProcessTimes`. Each set except stress has three independent schedules of one discarded warmup then five measured rounds. Order rotates with shuffled offsets, each arm occupies each position once in a heat. For unions, sum the same numbered rounds across the specified sets first. Subtract the heat median null total from each round, trim one at each end, round the three-run mean half-even to microseconds and shift all arms equally if the lowest result is negative. Report means across heats. The three stress rounds are diagnostic only. All raw totals and nulls are retained.
- Warm runs time `solve(bytes)` and a no-op callable in the same process after a pilot. Repeats per arm and file were 81 (s), 74 (h), 51 (t), 5 (other 30 original files), 112 (mix0) and 1 (stress), totaling 23,229 measured calls per arm. Divide each file's CPU by that count, sum files in order, deduct the median control and average each block of five, ten rounds per set. Three rounds for stress. These measure solver work with parsing, without Python startup or filesystem overhead. CPU is the decision metric. Wall and cycle counts are diagnostics. The paired sign-test tail in `summary.csv` excludes ties and is descriptive only. There is no local reproduction of the official one-sided confidence decision.
- [exact.json](evidence/review/exact.json) records the exact values and digests. [extended.json](evidence/review/extended.json) records forced and natural fallback coverage. The four `*-grade.json` files are raw human-readable CLI stdout, with matching stderr. [cold.csv](evidence/review/cold.csv), [mix.csv](evidence/review/mix.csv) and [warm.csv](evidence/review/warm.csv) contain all measurements. [blocks.csv](evidence/review/blocks.csv), [per-file.csv](evidence/review/per-file.csv), [summary.csv](evidence/review/summary.csv) and [bounds.csv](evidence/review/bounds.csv) include negative results. Per-file means use the corresponding mean null to expose additivity and noise. A nonpositive baseline has no meaningful percentage.
- To recompute only the tables, run `python3.13 -P -s evidence/review/analyze.py` in the review checkout with `TSP_OUT` unset. For a fresh Windows replay, set `TSP_KIT` to the extracted kit, `TSP_BIN` to a directory containing `python3.13.exe`, `TSP_OUT` to a fresh project directory, and `TSP_CPU` to a valid logical index. Git must have the build commit. Set `TSP_SOURCE` if the Git repository is elsewhere. Run the following from the review repository. The runner waits below 1536 MiB available.

```powershell
foreach ($stage in 'exact','smoke','cold','mix','extended','grade','warm') {
    python3.13 -P -s evidence/review/review.py $stage
    if ($LASTEXITCODE -ne 0) { throw $stage }
}
python3.13 -P -s evidence/review/analyze.py
```

## Session and handoff

The Orca transcript views in `orca-progress.json` and `orca.json` are byte-for-byte CLI exports of this review in progress. Orca reports a limited window, so they only cover part of this session. They do not include the later commit, push and dispatch close. The full recorded session remains local. No session was rebuilt, trimmed by hand or packaged here. The main chat must use the official bundle workflow with the actual recorded session family, Martin's original words and the specified origin `other`. No registration, payment, wallet access or submission was performed.
