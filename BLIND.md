# Ice Slide independent review · KEEP A

Retain the 2,023-byte A candidate at `transfer-20261227-iceslide-build2` commit `a18746a01f504e06e8e97eeea91491ba2c5340b2`. The 2,927-byte B candidate passes the same correctness checks, but misses the required stable CPU reduction of more than 3%. Ice remains a replacement option. The Knight/Ice choice and any entry decision remain open. No solver changes, submission, session work or packaging.

## Correctness

The public kit's unmodified scorer run offline gave **A 100/100, B 100/100**, each 4/4 with `passed=1`. The public files were also run twice each with their original IDs. Every scored output matched the reference bytes including the final LF.

The independent oracle frames the board with walls, queues legal stopping cells by increasing slide count, and records the first slide reaching **every crossed cell**. This catches mid-slide goals and distinguishes a board's greatest pass distance from its answer. I reran the pinned early-exit oracle too. Both solvers, both searches and the corresponding expected answers agreed on **432,970 board occurrences** per solver. The tests below overlap in board families.

| Set | Boards | Checks and limitations |
|---|---:|---|
| Public kit | 17,791 | 5 worked, 13 edge, 8,874 and 8,899 practice |
| Existing two proxy sets | 181,068 | 20 files. Only 94,094 distinct boards when counted separately per file. 131,252 unreachable, 117 with a cell first crossed beyond slide 30. Useful for regression only. |
| New independent draw | 90,534 | All distinct. Matches each of the ten published group, board and cell totals, 951 inputs and 26,982,858 cells in all. Every pass distance ≤30. Of these, 25,316 are unreachable. |
| Exhaustive 3×4 windows | 135,168 | All 132 ordered starts and goals × 1,024 wall patterns, padded to legal dimensions. Interleaved widths give 127, 128, 129 and 640 records per width per file to test batch boundaries. |
| Extra long-path test | 8,409 | Derived by transforming 4,210 public boards. Reachable answers are 20–30, or unreachable with a pass distance ≥20. Deliberately skewed. |

A checks a contiguous segment for the goal before queuing its two endpoints on the other axis. A segment's first visit already offers both endpoints at minimal depth. Continuing on the same axis cannot add a better stop. B uses packed bitsets per width, isolated by a wall stride, with forward endpoint search and reverse reachability. The reverse search can move back from a stop only on an axis where that stop is an endpoint. Its initial reverse layer instead includes the goal's entire row and column segments, allowing a goal to be crossed in flight. Neither solver needs a guessed answer, file ID, precomputed board table or depth cutoff. Both rely on the specified exact LF input layout.

## CPU results

Times are sums in **milliseconds** for each row, rounded to 0.001 ms. A saving is `1 − A/B`. The two practice files and the fresh ten-file set were the primary workloads in the [pre-timing protocol](PROTOCOL.md). Every one of the 120 timed warm pairs and 120 cold pairs on those workloads favored A. Across both heats, the smallest per-file trimmed CPU reduction was 34.409%.

| Workload and heat | Warm A | Warm B | A saving | Cold net A | Cold net B | A saving |
|---|---:|---:|---:|---:|---:|---:|
| Practice 1 | 325.521 | 559.896 | 41.860% | 296.875 | 505.208 | 41.237% |
| Practice 2 | 302.083 | 463.542 | 34.831% | 307.292 | 505.208 | 39.175% |
| Fresh 1 | 1,070.313 | 1,877.604 | 42.996% | 1,109.375 | 2,015.625 | 44.961% |
| Fresh 2 | 1,091.146 | 1,885.417 | 42.127% | 1,161.458 | 2,052.083 | 43.401% |
| Proxy 6122702 | 1,088.542 | 2,000.000 | 45.573% | 1,156.250 | 2,083.333 | 44.500% |
| Proxy 6122703 | 1,111.979 | 1,932.292 | 42.453% | 1,182.292 | 2,062.500 | 42.677% |
| Long paths 1 | 234.375 | 221.354 | −5.882% | 250.000 | 244.792 | −2.128% |
| Long paths 2 | 231.771 | 226.563 | −2.299% | 244.792 | 244.792 | 0.000% |

The fresh set has easier solvable boards than practice, averaging 7.63 versus 12.46 slides. The additional long-path test raises this to 24.59, making A visit many more segments while B can share bit operations within batches. **B's saving over A** there was 5.556% then 2.247% warm, 2.083% then zero cold. Cold wall time slightly favored A in both heats. This is the strongest observed case for B and fails the stability rule. Selecting B on a favorable preset or adding a runtime switch has no support here.

Windows CPython 3.13.16 on one logical CPU. Warm timings include parsing, solving, formatting and checking in memory. Cold runs start a new interpreter with `-P -s`, new output directory and different working directory. Each file has one untimed round and five timed rounds, all six A/B/null orders across the six rounds. Drop each extreme and average the middle three. Cold CPU subtracts the file's median timed null CPU. Observed CPU granularity was 15.625 ms. The [summary](evidence/summary.csv) also reports unadjusted cold wall times, including all four public files. Across all 600 candidate cold benchmark processes including warmups, the largest per-file wall times were A 277.7748 ms and B 345.0182 ms, below 1,500 ms locally. Initial available RAM was 2,281 MiB, sampled minimum 1,580 MiB and minimum at timed harness call sites 1,927 MiB. No hidden test, official timing, ranking or confidence claim follows from these local results.

## Reproduction

Run `python stats.py` to recompute the summary directly from the stored CSVs. Columns use microseconds and the raw files store nanoseconds including loop counts and round zero. The source pins below are SHA-256 of exact Git blob contents.

| File | SHA-256 |
|---|---|
| A/main.py | `1b204c9f637dd8aeb0d184d9cbc6d4011b3bea7c1d30bfc45af0a37b30b643c5` |
| B/main.py | `ef06197ec6269c8c1fef59549819cd447006d752d57129bb71cc000f115764b2` |
| oracle.py | `9186d8f71d68ad8d70ecaf4c506d0a6d2517479b00bad40ec2729ed607589520` |

For a fresh run use a separate project directory with only these review scripts and a sibling `iceslide-build2` repository containing the pinned commit. Its ignored `local` directory must contain the public kit and, for the optional proxy run, the two existing sets of ten input/answer pairs. Keep all new outputs local. Use Windows PowerShell on a single logical CPU with Python 3.13 and Node supporting TypeScript (tested with Node 24.19.0). The Windows API calls here belong only to the measurement harness. The review tree is separate from either candidate.

```powershell
[System.Diagnostics.Process]::GetCurrentProcess().ProcessorAffinity = [IntPtr]1
$python313 = uv python find --offline --no-python-downloads 3.13
& $python313 -B fresh.py
& $python313 -B deep.py
& $python313 -B check.py public proxy fresh window deep
& $python313 -B score.py
& $python313 -B bench.py public-1 public-2 proxy-1 fresh-1 fresh-2 deep-1 deep-2
& $python313 -B stats.py
```
