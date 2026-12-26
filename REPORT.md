# WeightedTile plan2 item 1 — reject and retain B

Keep clean 1ef7615ae10a02eae17c5dafa1261fd01428e729. This transfer branch is evidence only. Its root main.py remains unchanged. No second experiment. Give reviewers only the blind directory, with no mapping or grades. Remap labels before any new independent trial if the reviewer knows previous labels.

## Mapping and mechanism

blind/B is the 4056-byte baseline. blind/A is the 4305-byte experiment (local clean grade commit d7636782f5b7336b6b0088bc2c4d1dd4cc3ffe23, +18/-15 lines). N is pass. Store parent and shared action, XOR on pop and check the precomputed finishing parent on zero-cost edges. Only a tile moving from the final cell can finish. A zero sentinel cannot equal a valid board. No ordering or heuristic changes.

Both matched 628/628 frozen answers from review cc5492ac and 113/113 additional independent answers. Every solver child matched full output bytes, including both official references. Diagnostic trace.json rows contain file, index, pops, expansions, zero edges, positive edges, high-price items left, active items left and SHA-256 of all popped boards in order (11 bytes little endian each). Both agreed per puzzle. Search XORs fell from 2,136,050 to 1,177,513. New cases used plan f55e6288 seed 27122704, generated after implementation and before testing those inputs. 35 sampled boards exceeded the generation budget. extra.py uses bidirectional Dijkstra and reverse A* from the prior review. No sampling cutoff in the solver.

## Local paired CPU in ms

|Suite|B|A|Saving|A wins|
|---|---:|---:|---:|---:|
|Warm 24 files|561.203|525.070|6.44%|10/10|
|Cold net 24 files|583.333|576.823|1.12%|2/4|
|Cold net 5 new files|164.062|161.458|1.59%|2/4|

Warm paired median gain 7.01%, pure 3 and 4 gains 3.96% and 7.08%. Cold net cycles improved 1.98% and 2.74%, but original subgroup cumulative cycles increased 0.36%. Both cold suites missed 3% and three wins. A fifth block cannot deliver four wins. Known qualification wall B/A 1242.66/1246.60 ms, new 314.26/296.65. Known original and held heavy sums 206.75/195.70 and 243.78/239.98 ms. Worst file B/A 114.19/134.27 ms, peak working set 21856256/20332544 bytes. Windows CPU ticks are coarse. No official confidence claim.

Run blind/stats.py to recalculate. Windows CPython 3.13.16 affinity 64, serial. In a disposable copy run test.py warm 10, test.py cold, test.py new and diag.py from blind. Warm GC disabled, pilot then balanced paired rounds per file normalized by repetitions. Cold block 0 is two qualification passes. Each subsequent block rotates all six orders, drops round zero, sums each suite per round and subtracts median pass CPU from trimmed five-round mean. Four blocks weighted equally. RAM first 3296 MiB, minimum observed in test and generation gates 2201, post-grade 2309. Pause below 1536.

Both clean worktrees passed grade-local twice each, valid, reproduced, score 100 and 2/2. grade.py depends on this machine's prior build local.py and kit. Raw grade JSON attached. build2-orca.json is unmodified stdout of orca agent read orca_session_id:988207d5-4752-47ac-8259-e779c3b8f8ae --limit 100 --json during work, limited=true. Native session retained. No bundle or submission.
