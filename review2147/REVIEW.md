# KEEP R · Game of Life Sprint · 28 December 2026 CST

Retain [ultra/shortlist/main.py](../ultra/shortlist/main.py), Git blob `1c95c404b57e08290856f961472ad76d2dd1eff2`, SHA-256 `d3d2f7d65e56a0cf33b6e52fa0942b968698c8c12344225524649558cc96ab49`. The transfer review changes no program bytes. This recommendation covers engineering selection only.

## Correctness gate

I checked the transfer head and frozen B, inspected the kit's task, scorer and heat definitions, and reran all four versions in an isolated project directory. No prior timing rows entered the calculation.

| Program | Local official process grade | L1 byte regrade | Fresh oracle slots | Additional large cases | Additional ring checkpoints |
|---|---:|---|---:|---:|---:|
| B frozen | 100/100, 2/2 | pass | 43/43 | 9/9 | 3,552/3,552 |
| P general change | 100/100, 2/2 | pass | 43/43 | 9/9 | 3,552/3,552 |
| M band change | 100/100, 2/2 | pass | 43/43 | 9/9 | 3,552/3,552 |
| R both | 100/100, 2/2 | pass | 43/43 | 9/9 | 3,552/3,552 |

All 15 kit files matched. Both exact outputs were `3 9000036` and `508 15006063682`. The inherited exact suite also passed, including exhaustive 3×4 boards, cycle skip boundaries, sparse routing and 21,824 column-height vectors. The added probes stress invalidation of frozen borders, wrap seams and unseen dimensions. See [method](METHOD.md), [official R log](results/grade-R.txt), [exact checks](results/exact.json) and [additional tests](results/edge.json).

## Cold CPU selection

4,558 fresh processes including every qualification, warm-up, measured pass and empty control. No row excluded beyond predeclared warm-ups, qualification and trimming. One Windows logical CPU, Python 3.13.16, whole-suite ordering reversed between blocks. Net CPU in milliseconds, lower is better. Equal block weights. The interval uses the kit's 90% two-sided difference calculation with a 15.625 ms observed local tick floor, equivalent to the one-sided 95% direction check.

| Measured rounds | B | P | M | R | B−R interval in ms |
|---|---:|---:|---:|---:|---:|
| First 5, block 1 | 1244.792 | 1234.375 | 1223.958 | 1119.792 | [38.433, 211.567] |
| First 5, block 2 | 1234.375 | 1109.375 | 1098.958 | 1119.792 | [41.015, 188.151] |
| All 8, block 1 | 1247.396 | 1260.417 | 1234.375 | 1109.375 | [86.928, 189.114] |
| All 8, block 2 | 1236.979 | 1132.812 | 1117.187 | 1127.604 | [42.000, 176.750] |

The five-round means were B 1239.5835 and R 1119.792 ms, a 9.664% reduction. Eight rounds gave B 1242.1875 and R 1118.4895 ms, **9.958%** less CPU. R beat B in 14 of 16 measured round totals. The net cycle reduction was 6.990%. Eight-round pooled null medians were 796.875 and 835.938 ms. The measurements support R over B. R's average also beat P by 6.529% and M by 4.873%, but the second block alone did not separate those alternatives from R. M actually beat R by 10.417 ms there.

| Subset, eight rounds | Slots | B ms | R ms | Reduction |
|---|---:|---:|---:|---:|
| First generated pack | 10 | 273.4375 | 242.1875 | 11.429% |
| Remaining slots | 33 | 962.240 | 878.907 | 8.660% |
| First of each digest | 37 | 1165.3645 | 1041.667 | 10.614% |
| Three-row band | 5 | 118.489 | 57.2915 | 51.648% |
| Outside band | 38 | 1114.5835 | 1057.292 | 5.140% |
| Sparse subset | 15 | 194.010 | 192.708 | 0.671% |

R's benefit persists after deduplication. Both blocks separate B and R on the held 33 and the distinct 37. In the smaller ten-file proxy the second interval includes zero [−26.667, 63.125] ms. Outside the band the second interval also crosses zero. The sparse difference is unresolved in both blocks. All five bands improve in both CPU and cycles. The highest-return change is the mixed-column guard. Replacing the existing uniform loop and adding only 14 net lines overall is proportionate. The general update gains less but contributes only one net line in isolation. I found no patch stack, input-specific bypass, unsafe reuse or duplicate fallback engine. [Static reasoning](AUDIT.md) covers the proof and shared limitations.

Per-file untrimmed mean CPU improved on 26 slots, tied on eight and worsened on nine. The largest loss was 3.90625 ms on 72168soup381, where cycles favored R. Both CPU and cycles worsened on 72169mixed, 72169gun, turnships and soup897. These are retained in [all file deltas](results/files.csv). The slowest R wall reading was 125.1166 ms on 72169soup381. The overall slowest, 236.9944 ms for B on soup173, occurred during qualification and used only 62.5 ms CPU. No case exceeded the 1,500 ms limit. Peak working set was 24.957 MiB for R and 24.922 MiB for B. R's adjusted wall/CPU ratios were 1.0311 and 0.9959 versus B's 1.0119 and 0.9954. A house baseline is unavailable.

## Scope and memory

After slot authorization the first reading was 1,464 MiB. The exact run started at 08:57:50 with 1,846 MiB available. Cold testing began at 1,598 MiB. The minimum during the campaign was 689 MiB at 09:00:45 while waiting outside any timed child. The cold before/after minima were 1,537/1,520 MiB, and testing ended at 09:04:58 with 2,767 MiB. Across earlier dispatches the first reading was 1,222 MiB and the lowest parked reading was 631 MiB. [RAM log](results/ram.csv) covers this run's gate. Full [raw timings](results/race.csv) and [computed results](results/readout.json) retain both blocks.

The sealed ten files, official platform and competing entries remain unknown. These results cannot determine final rank. The official local process grade has no transcripts and does not establish prize eligibility. No session, bundle, payment, entry or submission was touched.
