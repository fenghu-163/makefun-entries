# Game of Life Sprint · 2026-12-27

**KEEP R for local transfer review. STOP tuning.** R saved 109.375 ms (9.261%) over frozen B in the two-block cold CPU comparison. The [standalone main.py](shortlist/main.py) is the exact file timed as K and checked against the development grader. Its Git blob is `1c95c404b57e08290856f961472ad76d2dd1eff2`, SHA-256 `d3d2f7d65e56a0cf33b6e52fa0942b968698c8c12344225524649558cc96ab49`. Frozen [B](../blind/B.py) remains unchanged at blob `59fb5bd79ef7aaadf4316000368cc0e39449d418` under parent `350846ab66a831bbb97955237bd89ae42430d415`. This transfer branch contains review code and evidence. The only candidate file is in shortlist.

## Official public correctness

The kit's full 15-file manifest verified. The process driver scored [B](results/grade-B.txt), [P](results/grade-P.txt), [M](results/grade-M.txt) and [R](results/grade-R.txt) at **100/100 (2/2) each**, with identical regrades. Both 50-point checks are exhausted. The public score has no headroom. It cannot establish a speed ceiling or a first place. The ten hidden files are unavailable. All timing numbers below come from local synthetic inputs.

All four passed 2,548 small cases, 78 boundary cases, 32,768 exhaustive 3×4 state comparisons, 48 cycle-boundary comparisons, 30 routing cases and all 43 manifest slots against fresh independent evaluations. The high-bit identity passed 16 truth rows. For the new band logic, 21,824 column-height vectors on widths 3 through 7 were also compared at 16 generations against the general B kernel. [Exact results](results/exact.json) and [source hashes](results/public.json) identify the inputs and programs.

## Local CPU comparison

Mean of two blocks in milliseconds after subtracting the median empty control and trimming one extreme at each end. The 43 slots comprise 10 original and 33 held, with six repeated inputs. Times use the kit's integer-microsecond rounding. Original, held and distinct inputs are also aggregated independently.

|Scope|B|P|M|R|R saving|
|---|---:|---:|---:|---:|---:|
|43, first five|1213.542|1156.250|1166.667|1091.146|10.086%|
|43, all eight|1180.990|1143.230|1126.303|1071.615|9.261%|
|Original 10, eight|256.510|240.885|253.906|236.980|7.614%|
|Held 33, eight|940.104|919.270|888.021|851.562|9.418%|
|Distinct 37, eight|1109.375|1072.917|1048.178|1005.209|9.390%|

|Block, eight rounds|B|R|B minus R|Local 90% difference interval|R faster|
|---|---:|---:|---:|---:|---:|
|1|1182.292|1062.500|119.792|[60.365, 179.219]|7/8|
|2, reversed|1179.688|1080.730|98.958|[64.528, 133.388]|8/8|

R also won 5/5 in each first-five comparison. The corresponding difference intervals were [103.359, 188.307] and [31.286, 166.630] ms. P alone saved 3.197% over eight rounds but both blocks included zero in the difference interval. M alone saved 4.631% but block 2 included zero. Only R cleared the [predeclared rule and anti-bloat prompt](PROTOCOL.md). The four labels were concealed in the measurement log until the end. This was a self-review. See the [correctness argument](REVIEW.md).

R combines a torus with copied end rows and a single packed adder with guarded reuse of stable partial columns on a three-row torus. It adds 14 lines and 514 bytes to B. The five long bands went from 113.281 to 52.083 ms. The five medium tori saved 6.250% and the ten primary finite soups saved 4.774%. Separate-file mean raw CPU across 16 timed measurements favored R on 27 files, tied on nine and favored B on seven. The largest mean regressions were 2.930 ms on acorn and turnships. These are smaller than the 15.625 ms clock tick for a single run. Independently, net CPU cycles fell 8.067% on the aggregate suite.

Qualification wall totals averaged 2305.187 ms for B and 2180.959 ms for R on all 43. On the original ten they were 499.600 and 499.706 ms, a slight R regression. R's slowest file took 114.270 ms (soup381), peak working set 25.043 MiB. B reached 131.219 ms and 25.027 MiB. No timed or qualification invocation failed its answer check or exceeded 1,500 ms.

## Audit and limitations

- [Raw measurements](results/heat.csv) cover all 4,558 launches. The file SHA-256 is `95ba3601d20a8e580281ba8185774be06d21ecfe775042ea6aedcef6ead28471`. [Label key](results/key.json) and [statistics](results/summary.json) allow independent recomputation using summary.py. The CPU timer reads Windows process kernel plus user time. The inherited runner uses an empty script as control. It interleaves programs by file and reverses the order in block 2. CPU 20, Windows, Python 3.13.16, Node 24.19.0. The server kit names Python 3.13.17 and Node 26.13.1. There is no local reproduction of the server containers, competitors, house wall/CPU threshold or leaderboard.
- The first grade attempt stopped on a missing os import in the review script before executing any grader. Fixed in f798841. The heat resumed after two qualification launches using a smaller shell to release memory. Both rows and the existing label key were retained. No timed result was discarded. The RAM gate paused between launches, including in round 2 of each block. Host load differed across the pauses.
- Anonymous label M shares a scratch directory name with candidate M. The measured staging order copied M to J before staging B as M. All four final label hashes and the empty control independently matched the correct pre-grade SHA-256 values. The replay helper now snapshots sources before writing labels. All 24 permutations passed in a separate scratch directory. The timings, solver files and raw evidence are from commit 8319642. Only the replay guard and report came afterwards.
- Available RAM started at 1,473 MiB. The [gate log](results/ram.csv) reached a minimum of 561 MiB during a wait. The minimum before a recorded child launch was 1,539 MiB. The minimum immediately after was 1,523 MiB. At heat completion 2,875 MiB was available.
- Local polish only. No entry, payment, wallet, submission, transcript export or bundle operation. This result does not establish prize eligibility. The local grades mark missing transcripts and unpriced cost. Provenance for the revised solver, Martin's original words and authorization still need coordinator review.
