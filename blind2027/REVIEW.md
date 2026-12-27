# TSP blind review · 28 December 2026

**KEEP V2** at `45df0aaee784ab8542f81ceca970091e01ba1212`. I would keep Lanes as a fallback experiment. Balance has one convincing local win, but it fails to repeat on the other packs. Exchange gives up too much time. No trial earns a switch on the evidence below. First place on the sealed tests remains unverified.

## Correctness and boundaries

I checked the pinned kit manifest and its 15 files, the clean three-file repositories, the committed blobs and the trial sources in `558ff3971785f9252dc4cca76c0cc2aa1344e5c8`. I read the competition rules, scorer and the timing code in the kit before running the comparison. I knew the labels and prior claim from the assignment. The order was shuffled for each timing round. I used the algorithms and raw measurements for the decision.

| Solver | main.py bytes / lines | Official local dev score | Cases and replay | Independent DP | Direct fallback | Search fallbacks |
|---|---:|---:|---|---:|---:|---:|
| V2 | 10,547 / 308 | 100/100 | 2/2, reproduced | 625/625 | 52/52 | 98 |
| Lanes | 11,056 / 316 | 100/100 | 2/2, reproduced | 625/625 | 52/52 | 98 |
| Exchange | 7,738 / 236 | 100/100 | 2/2, reproduced | 625/625 | 52/52 | 149 |
| Balance | 9,924 / 280 | 100/100 | 2/2, reproduced | 625/625 | 52/52 | 60 |

The kit's `grade-local --driver process` returned valid, clean, reproduced results, 50 points from each file. It reported **no official CPU time**. The local grader ran Node 24.19.0 against a Node 26.13.1 server version. The first V2 result hit an overly strict assertion in my reviewer script. I checked the diagnostic, allowed only that Node warning, and reran the entire four-way comparison. Local Python was 3.13.16, the pinned server image names 3.13.17. The local process has no container isolation or image digest.

I reconstructed 63 locked files, checked graph sizes, weights, symmetry, diagonal, input and output hashes, and recomputed all answers by full Held–Karp before comparing them with the saved answers. The 173 graphs of at most eight vertices also matched permutation search. Both public files matched the kit byte for byte. The frozen verifier passed on each program with 1,780 exhaustive, 936 permutation, 221 forward-DP and 1,157 relabel checks plus its edge and public tests. These checks overlap. I called each fallback directly on the 36 force and 16 edge graphs, including 16,000,000 and 15,000,000 answers. The ordinary screen counted natural fallback calls separately.

## Cold measurements

Each cell shows **net CPU milliseconds per pack** in the five-round main comparison and then with the sixth playoff round included. These are local estimates. One fresh process ran each file, in a separate working directory with Python 3.13 `-P -s` and one logical CPU, including startup, parsing and output. The driver checked exact bytes after each run.

| Pack | V2 | Lanes | Exchange | Balance |
|---|---:|---:|---:|---:|
| Public, 2 files | 0.000 / −3.906 | 15.625 / 15.625 | 5.208 / 7.812 | 5.208 / 7.812 |
| s, 10 files | 41.667 / 23.437 | 31.250 / 27.343 | 151.042 / 128.906 | 41.667 / 27.343 |
| h, 10 files | 52.083 / 50.781 | 46.875 / 50.781 | 156.250 / 156.250 | 20.833 / 23.438 |
| t, 10 files | 62.500 / 66.406 | 41.667 / 46.875 | 151.042 / 148.438 | 52.083 / 62.500 |
| q, 10 files | 52.083 / 42.969 | 36.458 / 27.344 | 46.875 / 42.969 | 46.875 / 42.969 |

Each of s, h and t has 95 locked graphs. For q I replaced the first graph in nine t files with fresh random, heavy or low-weight instances where nearest neighbor from every start followed by best-improvement 2-opt missed the optimum. The remaining 86 graphs are reused, so q is correlated with t. The nine new answers were independently recomputed and all solvers returned the correct bytes in all seven runs. This is only one hardness filter. The organizer also tuned against relocation moves and many random initial tours. None of the private tests was available.

I followed the kit's `grader/code-heat.ts` structure for the main and playoff calculations. Sum per-file process user and kernel CPU over the whole pack, exclude one warm-up, subtract the pooled median control from each counted round, trim one at each end and average. The control here writes one empty output. The Windows clock reads in 15.625 ms steps. I retained negative net readings before the leaderboard's common offset. V2's public −3.906 ms reflects control noise. Trimmed gross public wall times over six rounds were 71.018, 59.890, 80.118 and 64.349 ms respectively in table order. The official contender screen instead uses the mean wall time of two graded hidden runs.

For a sensitivity check, I summed corresponding rounds before trimming. The intervals use Yuen's winsorized variance, a 90% two-sided t interval with three degrees of freedom for six rounds, a one-tick half-width floor, and the root sum of squared half-widths for a pair. This approximates the kit's one-sided 95% comparison at equal round counts. Windows process timing, memory pauses between processes and reuse of inputs limit the inference. The official grader can use different clocks and competitors. These combined diagnostics do not predict the hidden ranking.

| Six-round comparison | V2 | Lanes | Exchange | Balance |
|---|---:|---:|---:|---:|
| s+h+t net CPU, ms | 117.188 | 113.282 | 421.876 | 101.563 |
| s+h+t+q net CPU, ms | 152.344 | 132.812 | 437.500 | 128.906 |
| Lead over V2 with pair half-width, ms | — | 19.532 ± 48.451 | −285.156 ± 57.490 | 23.438 ± 73.670 |
| s+h+t+q gross wall, ms | 1169.077 | 1149.825 | 1550.342 | 1164.220 |
| s+h+t+q gross cycles, millions | 2280.7 | 2256.8 | 3142.8 | 2268.3 |

**Evidence against keeping V2.** Balance beats V2 on h by 27.343 ± 22.097 ms. It wins five of six CPU rounds there. It ties on q, loses on s and has only a small lead on t. Its trimmed cycle count on h is just 0.94% lower. Lanes has lower aggregate wall and cycles but no actual fallback on s, h or t, so that difference cannot come from its new DP. Its q advantage is one tick against a 35.997 ms comparison half-width. Exchange falls back ten times across s/h/t against zero for each other solver. A source saving alone cannot rescue those repeated losses.

## Tail risk

Single cold wall times in milliseconds on deliberately unbalanced 32-graph batches are a separate check. Each has one graph at the indicated maximum and 31 more at size 14. The hidden description does not specify this skewed construction.

| Batch / cap | V2 | Lanes | Exchange | Balance |
|---|---:|---:|---:|---:|
| 14 / 800 | 649.591 | 460.922 | 739.820 | 516.945 |
| 15 / 1000 | 679.148 | 490.375 | 784.210 | 403.563 |
| 16 / 1900 | 712.746 | 510.780 | 825.420 | 526.516 |

There were no observed cap misses in 1,188 candidate processes plus 297 controls. V2 has only 150.409 ms of local margin on stress14. Lanes saves 188.669 ms there and also cuts a selected 16-city plane case from 108.857 to 62.210 ms in the instrumented in-process screen. Balance reduces natural stress fallbacks from 96 to 58. These are the strongest reasons to revisit the decision if the target distribution changes. One run per stress file gives no worst-case guarantee.

## Review of the algorithms

I checked the bounds before comparing timings. I did not use the builder's scoreboard to select inputs. Each candidate reads the one input file, preserves graph order, and has no network, external package, fixture hash, sample identifier or hardcoded answer. The same LICENSE and verify.py accompany all four programs.

* The three-city formula closes the only cycle. On four cities a tour omits one perfect matching, so omitting the most expensive one minimizes cost. In the tree shortcut each accepted new vertex attaches as a leaf at the checked distance from every old vertex. Nonnegative edge lengths make twice the tree weight both necessary by cuts and attainable by shortcutting a doubled walk. Zero edges can cause a missed shortcut without accepting an inconsistent metric. For additive distances, summing the checked identity along the chain between the two neighbors of zero gives exactly the expression returned.
* In V2 every completion pays the vertex prices twice. Including the offset once in the initial cost restores the original scaled cost. The residual unseen path contains a spanning tree. Taking the cheapest attachments to its two ends, with a second choice when both hit the same city, is a lower bound even with negative reduced edge costs. For each nonnegative removed cut toll a completion crosses at least once for separated ends, twice for same-side ends with unseen cities across the cut. The paid path already uses unreduced tolls. The initial degree bound may omit these nonnegative tolls safely. XOR of incident sets maintains Prim's border, restricted to the unseen subgraph. A mask and unordered endpoint pair fully specify the remaining problem. Four bits per city cover indices through 15. Interchangeable unused twins have equal costs to every third vertex, so relabeling the pair preserves a completion. The next smaller integral tour is at least 32 scaled units cheaper. The heuristic supplies a feasible upper bound only.
* The scalar fallback joins complementary paths through the same meeting city. With m = N − 1 and h = floor(m/2), the internal sets have sizes h and m − 1 − h, both available. Its sentinel 16,000,001 exceeds every possible answer. The worst fallback still costs O(N² 2^N) time and O(N 2^N) space per graph. Limiting search nodes controls unproductive search work but cannot bound a batch to its wall cap.
* Lanes changes only this fallback. A partial path including unused endpoint lanes has at most eight edges. Its maximum 8,000,000 and the combined maximum 16,000,000 both fit in 24 data bits. The 25th bit guards subtraction, and a retained guard expands into a mask of its own lower 24 bits. There is no cross-lane carry or borrow. This additional bit arithmetic pays only on actual fallback calls.
* Exchange uses an explicit minimum 1-tree with two root incidences. All degree-two leaves of this search are cycles because the tree is connected and has N edges. At an overfull vertex any tour must omit a nonfixed incidence. Branching by the first omitted edge keeps earlier ones fixed. Removing a non-root edge permits the cheapest replacement crossing the two tree components, or for a root edge the cheapest remaining root incidence. This preserves the minimum constrained relaxation by the cut property. Once two incidences are fixed, discarding spare edges there cannot discard a valid tour. Branches can still explore other overfull 1-trees, so the fallback rate matters more than the source reduction.
* Balance replaces the group calculation, adds a majority-side price initialization and removes the heuristic tour and degree test. The new prices remain valid because all cycles have degree two. The first complete descent supplies its incumbent. Dropping the early test can cost time on easy instances. Its extra detector deserves credit only for measured work avoided on relevant inputs.

## Reproduction and handoff

The [runner](review.py) and [aggregate check](aggregate.py) use the original Windows project layout. Place this review in a fresh sibling directory of `kt-freeze-final`, `tsp-ultra1814`, `tsp-build`, `tsp-blind-20261227` and `tsp-astra-20261226`. The runner uses the existing committed trial snapshots under `tsp-ultra1814/local`, matching each blob to the transfer tree and the frozen companion files. The locked input sources and hashes are in `locked()`. Run the following from that fresh review directory in the authorized serial slot, with no prior evidence or scratch directories.

```powershell
& '..\tsp-astra-20261226\bin\python3.13.exe' -B -u review.py grade exact screen verify adversarial cold summarize
& '..\tsp-astra-20261226\bin\python3.13.exe' -B aggregate.py
```

See [source pins](evidence/sources.json), [recomputed answers](evidence/oracle.json), [fresh inputs](evidence/fresh.json), [per-pack results](evidence/summary.json), [comparison details](evidence/comparisons.json), and the per-solver grade, verifier, screen and raw cold CSV files in [evidence](evidence/). All measured runs used logical CPU 26. The first official attempt began at 1,588 MiB available. The complete run began at 1,809 MiB, reached a sampled low of 496 MiB while parked and finished at 1,977 MiB. The lowest active subprocess sample in that run was 1,481 MiB. Intake was 1,368 MiB and the lowest pre-run watch sample was 362 MiB. The [runner log](evidence/ram.csv) uses UTC. The long memory pause occurred within s warm-up, before counted rounds. No waiting time entered a process clock.

This is a review transfer only. All local grades report `no_transcripts` and `cost_unpriced` and mark prize eligibility false. The freeze is unchanged. No bundle, entry, payment or submission was made. Any later release still needs the original verbatim session record, the official bundle process with origin `other` and Martin's original words, provenance validation and Martin's final confirmation.
