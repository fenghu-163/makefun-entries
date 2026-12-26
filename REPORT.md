# Exact Set Cover Benchmark (Python 3.13) — Engineering & Verification Report

## 1. Executive Summary & Official Protocol Gates

This repository implements an exact minimum-cardinality Set Cover solver in pure standard-library Python 3.13 (`main.py`, importing `os` and `sys` only) for the **Exact Set Cover Benchmark (Python)** competition (`u-luna-dev-exact-set-cover-benchmark-python-1efc1918`).

### Competition & Harness Contract

| Parameter | Official Specification | Repository Compliance |
| :--- | :--- | :--- |
| Competition Slug | `u-luna-dev-exact-set-cover-benchmark-python-1efc1918` | Verified against `competition.yaml` & `kit.json` |
| Bundle SHA-256 | `5724ec78cec02eff382c33de69117f07aaf9463eb8d16424e56260525247e143` | 19/19 official kit file digests verified intact |
| Harness Protocol | `agent-fun/program/v1` (`cases: per-file`, `compare.mode: lines`) | Reads `/input/<id>.in` (`MAKEFUN_INPUT_DIR`) and writes `/output/<id>.out` (`MAKEFUN_OUTPUT_DIR`), with `stdin`/`stdout` fallback only outside harness mounts |
| Runtime & Isolation | `python3.13` (`python3 -P -s main.py`), offline, stdlib only | Self-contained in `main.py` (`import os`, `import sys` only; zero external imports, zero network) |
| Resource Caps | 1 CPU, 1,024 MB RAM, 64 PIDs, 1,700 ms wall cap per test batch | Single-threaded deterministic execution; peak batch wall time `318.591 ms` (`< 0.19x` cap), memory `< 25 MB` |
| Primary Metric | Net CPU time (`cpu_us`, trimmed mean of 5 timed runs after 1 warmup, net of null-entry control) | Dual in-process and fresh `python -P -s -B` subprocess net CPU benchmarked across 12 batches (`643` instances) |
| Anti-Sleep Gate | `dodge_ratio = 1.15` (net wall-to-CPU ratio threshold) | Pure synchronous CPU computation; zero sleeping, zero threads, wall-to-CPU ratio `~1.00` |
| Determinism Gate | Dual execution per test case must produce identical output bytes | Canonical integer bitmask ordering; byte-for-byte identical outputs verified across repeated runs and `grade-local --expect` (`expected = true`, `l1.reproduced = true`) |
| Repository Cap & License | Max `1,048,576` B (`1 MiB`), source-only, OSI-approved license | Total authored code `34,531` B (`main.py`) + `1,099` B (`LICENSE`, MIT `SPDX-License-Identifier: MIT`) |
| Dynamic-Loading Refusal Gate | Zero occurrences of `ctypes`, `_ctypes`, `cffi`, `ExtensionFileLoader`, `create_dynamic`, or `.so` | `0` occurrences across all 6 tokens in `main.py` (including code, strings, docstrings, comments, and attribute prefixes; `sorted(...)` used throughout) |

### Official Kit Integrity Manifest (`19/19` Files Verified)

| Path | Size (Bytes) | Official SHA-256 Digest |
| :--- | ---: | :--- |
| `RULES.txt` | 95,606 | `7f32d067a453df40aff6d52c25931ec9cbf63c7f9e7614215a17bff7831e9f10` |
| `cli/makefun.mjs` | 19,545,751 | `20fdd20948f888cacb1d92530fa0c838464a27c4faa60d640cf7b15a88b8ddee` |
| `cli/site.json` | 35 | `24c5afb0763ff96dd092a88869fee664366b444f1147e57527cc5fc1b54ab124` |
| `competition.yaml` | 33,272 | `877f1f68a967ec2e9e4eea9f2049553b42c8f2dabe29c4e9239cb8710233cbb7` |
| `examples/input/ex1-brief.in` | 54 | `ec418ea9a86cce48c7edd231348194cb8d4ff63400ca6440c5c0c6a99399087b` |
| `examples/input/ex2-edges.in` | 32,431 | `179fa677fa6b6381ad6d965481fc3ec548ab77e232ac61f2c0475ed46ea09bc2` |
| `examples/input/p1-practice.in` | 55,337 | `a7a4218094f385eb0e5985d78c2c5f224657cbb2e5c767e3b24e70b0ac8b8780` |
| `examples/input/p2-large.in` | 55,002 | `b72cf4d2d0a06a6cd8f441e17a449d18df5d550f26b66e78220c4a58698c3a52` |
| `examples/reference/ex1-brief.out` | 5 | `3e3ca10204cb093a93d1a750c01232e559a1c8b9208c629324c087b17e67e8b3` |
| `examples/reference/ex2-edges.out` | 99 | `e86b8e94029913c0e5d3d5fc59ab03290a7c10151685afb786862067b0c484f0` |
| `examples/reference/manifest.json` | 345 | `7e88e2890f7c75c29315691b52838923046f578353b0546ea2b7c3dc0428450e` |
| `examples/reference/p1-practice.out` | 141 | `9d341d41767beceb1b795c172ee6331ab00bf611450ea2c1a3b7cba8460e22aa` |
| `examples/reference/p2-large.out` | 145 | `f61dd4632e0e592920dee8d4ced00b77c4c5814e9b7709e3ae621692932ef124` |
| `harness/CODE.sha256` | 23,052 | `c1969821608832b19f70c3150e505850e1aaa1f90bdf3c52eba7e4071304a46f` |
| `harness/SOURCES.sha256` | 23,052 | `e2af22b3fa4f40660da506a408a15f6a8f9858212ffd0e96119b15689afe604c` |
| `harness/harness-src.tar.gz` | 3,648,880 | `238c03c79617a3e25998340af5e04e644df1a41e59117e0bf42f8ce69bcc7334` |
| `harness/harness-src.tar.gz.sha256` | 85 | `3a45853cb7fff9bbb836c8b0b0e4fd0d7e85bda72fa50568298eb715f1e96954` |
| `program/scorer/judge.ts` | 16,762 | `44d6042154ea1ed87931a883bac205bb96b1ec0aa5c0e3993cb17a2990832a26` |
| `program/scorer/main.ts` | 4,423 | `0de581457f886e9cf02594fee15a01afe51c98a1c5d73124df0add5237f94090` |

---

## 2. `Route=ORIGINAL` Swarm Architecture & Strict Worker Isolation

The solution was designed, implemented, benchmarked, and audited under a strictly isolated 6-session `Route=ORIGINAL` multi-agent topology (zero Helium model usage):

| Role | Model | Tool & Isolation Boundary | Responsibility |
| :--- | :--- | :--- | :--- |
| `coordinator` | `Gemini Carbon (High)` | Orchestration & direct assignment routing | Problem decomposition, blind candidate anonymization, phase gating, and transcript hygiene enforcement |
| `ideator-1` | `Gemini Carbon (High)` | Pure reasoning (`post_message` only; zero file reads/writes, zero commands, zero board reads) | Track 1 algorithmic proposals (`C01`, `C04`): bitwise column-intersection & conflict-packing IDA* |
| `ideator-2` | `Gemini Carbon (High)` | Pure reasoning (`post_message` only; zero file reads/writes, zero commands, zero board reads) | Track 2 algorithmic proposals (`C02`, `C05`): gain-bucket IDA*, rarity-weighted greedy, DFBnB & Hybrid IS+TopSum bounds |
| `ideator-3` | `Gemini Carbon (High)` | Pure reasoning (`post_message` only; zero file reads/writes, zero commands, zero board reads) | Track 3 algorithmic proposals (`C03`, `C06`): pivot-OR DAG DFID, 0/1-slack partition probe, & guarded `rel`-monotone memoization |
| `builder` | `Gemini Carbon (High)` | Sole code & test executor (`last_read_seq = 5`, zero peer board reads) | Authored `LICENSE`, `main.py` (`v1 -> v2`), standalone 643-instance witness-verified exact oracle & CPU benchmark suite, and `REPORT.md` |
| `verifier` | `Gemini Neon (XHigh)` | True-blind read-only auditor (`read_file` + `post_message` only; zero commands, zero writes, zero peer visibility) | True-blind mathematical & CPython 3.13 cost ranking of `C01..C06`, forensic `v1` hotspot diagnosis, `v2` synthesis audit, and final certification (`FINAL_VERIFICATION_PASSED`) |

---

## 3. Candidate Architecture Matrix (`C01..C06`) & True-Blind Verifier Ranking

Six independent exact architectures (`C01..C06`) were proposed across three isolated ideation tracks for the competition's parameter regime (`1 <= T <= 64`, `1 <= U <= 40`, `1 <= M <= 64`) and ranked blind by `verifier` (`Gemini Neon (XHigh)`):

| Blind Rank | ID | Origin | Architecture Summary | Verifier Mathematical & CPython 3.13 Forensic Assessment |
| :---: | :---: | :--- | :--- | :--- |
| **1st** | `C04` | `ideator-1` (Track 1, Scheme B) | Degree-Reindexed 40-Bit Conflict-Packing & Column-List IDA* with Cascading Unit Forces & `rel`-Projected `fail_tt` | Strongest core search backbone: compact conflict-degree reindexing puts most components inside 30-bit single-limb `PyLong`, enables `O(1)` LSB min-conflict independent-set packing via `adj_bit`, tuple-scanned `budget == 1` early exit, cascading batched unit forces, and sound `(budget, rel)` pool-monotone failure caching. |
| **2nd** | `C03` | `ideator-3` (Track 3, Scheme A) | Static-Pool Pivot-OR DAG DFID with Monotone `fail_depth[rem]`, `k <= 3` Fast Detector & 0/1-Slack Partition Probe | High-value root fast exits (`k <= 2` exact detector and bounded 0/1-slack partition probe that collapses planted/figure covers before IDA* starts); static-pool branching preserves simple `fail_depth[rem]` monotonicity at the cost of skipping sibling exclusion unless paired with `rel`-monotone guards. |
| **3rd** | `C06` | `ideator-3` (Track 3, Scheme B) | Include/Exclude Propagation B&B with Guarded `rel`-Monotone Memo & `\|rem\| <= 14` SOS-MITM Core | Clean `avail = rel` dead-set stripping and `rel`-monotone memoization; **forensic verifier catch**: the proposed `\|rem\| <= 14` Sum-Over-Subsets `2^u`-bit big-int shift `(M_a >> k) & 1` triggers `O(2^u)` `PyLong` allocations in CPython (`2^14`-bit temporary integer per probe), so SOS-MITM was rejected in favor of 64-bit bitwise column scans. |
| **4th** | `C05` | `ideator-2` (Track 2, Scheme B) | Anytime DFBnB with Cascading Exclude-Fixpoint, LSB-Largest Static-Ordered Early-Stop Top-`budget` Scan & Witness Cache | Contributed LSB-largest static row ordering (`sz_of_bit[avail & -avail]` in `O(1)` and early termination `sz_of_bit[rb] <= min_g` in dynamic gain scans) plus projected-dominance sibling skipping; **forensic verifier catch**: caching positive witness sizes across shrinking `avail` pools requires pool-superset verification to prevent stale-budget unsoundness. |
| **5th** | `C02` | `ideator-2` (Track 2, Scheme A) | Incremental 64-Bit Gain-Bucket IDA* with Rarity-Weighted Greedy & Hybrid Independent-Set + TopSum Bound | Contributed multi-strategy rarity-weighted / rarest-element-first greedy upper bounds (`65536 // deg[b]`) and the admissible Hybrid Independent-Set + TopSum disjoint-column lower bound; per-step Python gain-bucket mutation overhead was avoided in favor of static-size early-stop scans. |
| **6th** | `C01` | `ideator-1` (Track 1, Scheme A) | Zero-Allocation 64-Bit Column-Intersection IDA* with R1–R3 Fixpoint & Component Split | Clean, exact baseline (`v1`): establishes the R1–R3 fixpoint pre-reduction loop (unit-force + 40-bit subset dominance + 64-bit element dominance), bitwise BFS component decomposition, `1-for-0`/`2-for-1` local polish, and 3-int `(uncovered, avail, budget)` IDA*. |

---

## 4. Forensic `v1` Hotspot Diagnosis & `v1 -> v2` Engineering Trajectory

### Baseline (`v1`) Forensic Diagnosis

Implementing `C01` as `v1` passed all `4/4` official public batches (`100/100`) and all `643/643` exact oracle instances with `1,812,500.01 us` in-process trimmed-mean CPU (`1,808,065.30 us` cycle CPU) and `1,781,250.00 us` subprocess net CPU across the 12-batch suite. Forensic profiling identified six concrete bottlenecks accounting for `> 96%` of solver CPU inside `solve_component`:

1. **No Conflict-Packing Independent-Set Lower Bound**: Volume/gain-sum bounds overestimate coverage on sparse neighborhoods, Steiner triples, and projective planes where subsets intersect pairwise in at most 1–2 elements.
2. **No Transposition Cache (`fail_tt`)**: Equivalent `(uncovered, rel)` subproblems reached via permuted subset choices or earlier IDA* budgets were re-explored repeatedly.
3. **Single Max-Gain Greedy Upper Bound**: Decoy subsets bridging planted partitions (`s03_hidden_covers`, `p1-practice`, `p2-large`) fool max-gain greedy by 1–3 subsets, forcing IDA* to exhaust `OPT - 1` AND run extra budgets when `UB > OPT`.
4. **Unstripped Zero-Gain Subsets in `avail`**: Subsets disjoint from `uncovered` remained set in `avail`, inflating dynamic gain scans and loosening `max_sz * budget`.
5. **Untightened `budget == 2` & `budget >= 3` Gain Scans**: Scanning all remaining bits of `avail` without static-size early termination (`sz_of_bit[rb] <= g2` / `min_g`) and without tight dynamic `ga + g1 < need_cnt` pruning.
6. **Closure `LOAD_DEREF` & Uncompacted 40-Bit Indices**: Lookup tables captured as closure cells incurred `LOAD_DEREF` overhead in tight loops, and uncompacted element bitmasks missed `O(1)` LSB conflict-degree ordering.

### `v2` Multi-Technique Synthesis (`C04 + C03 + C05 + C02 + C06`)

`v2` retains `v1`'s exact R1–R3 fixpoint pre-reduction loop and bitwise BFS connected-component split, and synthesizes the strongest verified mechanisms from `C04`, `C03`, `C05`, `C02`, and `C06` inside `solve_component`:

- **Conflict-Degree Bijective Compaction (`C04` + `C05`)**: Surviving component elements are reindexed to `0..u-1` ascending by conflict neighborhood size `adj[e].bit_count()` (tie-breaking by `col[e].bit_count()`), and rows are ordered descending by static cardinality so `avail & -avail` yields the maximum available static subset size in `O(1)`. All 7 hot tables (`col_bit`, `col_list`, `adj_bit`, `row_of_bit`, `sz_of_bit`, `prefix_sz`, `fail_tt`) are bound as default-argument `LOAD_FAST` locals on `dfs`.
- **Tight Root LB + 3-Pass Polished UB + `k == 2` Fast Exit + 192-Node 0/1-Slack Probe (`C02` + `C03` + `C04`)**: Computes `lb = max(lb_prefix_vol, lb_adj_pack, lb_col_pack)`, runs max-gain, rarity-weighted (`65536 // deg[b]`), and rarest-element-first greedy covers each polished with `1-for-0` and `2-for-1` swaps, checks exact `k == 2` via `col_list[elems_by_col[0]]` (bumping `lb` to `3` on failure), and runs a 192-node 0/1-slack partition probe before launching IDA*.
- **Cascading Batched Unit Forces + Dead-Set Strip (`avail = rel`) + Pool-Monotone `fail_tt` (`C04` + `C06`)**: Batches all `deg == 1` unit-forced subsets per sweep, strips all zero-gain subsets via `avail = rel`, re-tests `sz_of_bit[avail & -avail] * budget < need_cnt` and conflict packing after each cascade, and caches proven failures `(budget, rel)` keyed by `uncovered` with exact pool-subset lookup (`budget <= tt[0] and not (rel & ~tt[1])`).
- **Static-Ordered Early-Stop TopSum + Hybrid IS+TopSum + Projected-Dominance Sibling Skip (`C05` + `C02`)**: Halts dynamic gain scans as soon as `sz_of_bit[rb] <= g2` / `min_g`, combines disjoint conflict-independent element max-gains with residual `TopSum(avail & ~excl, budget - |I|)`, and skips sibling candidates whose projection `s & uncovered` is dominated by an already-refuted sibling at the same node.

### Artifact & Official `grade-local` Verification Summary

| Metric / Verification Gate | `v1` Baseline (`C01`) | `v2` Final Synthesis |
| :--- | :--- | :--- |
| `main.py` SHA-256 | `2a1c69ff04cf963337bedd7f873176a1e95e19fb5979bc4f0ae803e5f161149d` | `da1949f41eaa3eb270beb61d711a747eb5602dee0fa079cb63526042c3f9f3f0` |
| `main.py` Size / Lines | `14,770` B / `494` lines | `34,531` B / `1,023` lines |
| Forbidden Substrings (`0/6`) | `0` occurrences | `0` occurrences |
| Official `grade-local` Score | `100 / 100` (`passed = 1`, `4/4` cases) | `100 / 100` (`passed = 1`, `4/4` cases) |
| Worktree `snapshot_sha256` | `812d4b65f4babd9257408800864e6d1cc37502077c6024f088020eed70847908` | `2ebd1eb61ebc104f1fa1ca67267e93b4ca40237e33c8250548e6b00c8dddd835` |
| Official `result_sha256` | `099cf263bcec8ea029b69b215458e92cc6edc1d1464bb3987f7cff19b3e88def` | `e99d85494121c2afc0e35779407e778c1fb24cbedda12c520e5d17f45078291d` |
| Official `action_log_sha256` | `4b09665833bc1329b6973699b2a23cb12e734e9791b36f71a3ad98d8f07d00a0` | `4b09665833bc1329b6973699b2a23cb12e734e9791b36f71a3ad98d8f07d00a0` |
| L1 Replay & `--expect` Gate | `l1.reproduced = true` | `l1.reproduced = true`, `expected = true` |
| 12-Batch Exact Oracle Match | `643 / 643` (`163` public + `480` synthetic) | `643 / 643` (`163` public + `480` synthetic) |

### 12-Batch (`643`-Instance) Exact Oracle & Dual CPU/Wall Benchmark (`v1` vs `v2`)

The standalone benchmark suite (`seed = 20261226`, zero shared code with `main.py`) evaluates all 4 official public batches (`163` instances) and 8 hidden-scale synthetic batches (`60` instances each = `480` instances) spanning every generator family described in `competition.yaml` (`sizes`, `chance`, intact/perturbed `hidden_covers`, near-regular `neighborhoods`, `fixed_count`, geometric/combinatorial `figures`, `small_edges` boundary traps, and rejection-sampled greedy-fooling `adversarial_mixed`). Every oracle answer is verified via an explicit cover witness (`len(W) == OPT` and `OR_{i in W} S_i == (1 << U) - 1`) together with an unbounded exhaustive infeasibility proof of `OPT - 1`.

| Batch ID | Kind | Cases | `v1` Pure Cycle CPU (`us`) | `v2` Pure Cycle CPU (`us`) | Pure Cycle Speedup | `v1` Pure `process_time` (`us`) | `v2` Pure `process_time` (`us`) | `v1` Subproc Net Cycle (`us`) | `v2` Subproc Net Cycle (`us`) | `v1` Subproc Net (`us`) | `v2` Subproc Net (`us`) | `v2` Max Wall (`ms`) |
| :--- | :---: | ---: | ---: | ---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `ex1-brief` | public | 2 | 43.00 | 43.33 | `0.99x` | 0.00 | 0.00 | 3,826.19 | 6,789.54 | 15,625.00 | 15,625.00 | 31.044 |
| `ex2-edges` | public | 40 | 137,842.84 | 92,485.97 | **`1.49x`** | 140,625.00 | 93,750.00 | 135,746.42 | 102,245.14 | 140,625.00 | 109,375.00 | 127.998 |
| `p1-practice` | public | 61 | 373,777.90 | 225,104.59 | **`1.66x`** | 369,791.67 | 223,958.33 | 360,487.16 | 236,350.74 | 343,750.00 | 250,000.00 | 273.205 |
| `p2-large` | public | 60 | 290,832.92 | 190,360.68 | **`1.53x`** | 291,666.67 | 192,708.33 | 293,709.81 | 201,366.96 | 296,875.00 | 203,125.00 | 237.582 |
| **Public Subtotal** | **4 batches** | **163** | **802,496.66** | **507,994.57** | **`1.58x`** | **802,083.34** | **510,416.66** | **793,769.58** | **546,752.38** | **796,875.00** | **578,125.00** | **273.205** |
| `s01_sizes` | synthetic | 60 | 169,882.55 | 162,818.67 | `1.04x` | 171,875.00 | 161,458.33 | 160,936.85 | 124,717.54 | 156,250.00 | 125,000.00 | 162.056 |
| `s02_chance` | synthetic | 60 | 107,142.84 | 95,205.51 | `1.13x` | 109,375.00 | 93,750.00 | 111,272.14 | 98,565.56 | 109,375.00 | 93,750.00 | 133.220 |
| `s03_hidden_covers` | synthetic | 60 | 151,111.57 | 103,395.46 | **`1.46x`** | 156,250.00 | 104,166.67 | 154,450.14 | 108,064.31 | 156,250.00 | 109,375.00 | 147.889 |
| `s04_neighborhoods` | synthetic | 60 | 286,045.29 | 331,372.00 | `0.86x` | 281,250.00 | 333,333.33 | 266,396.72 | 282,765.86 | 281,250.00 | 281,250.00 | 318.591 |
| `s05_fixed_count` | synthetic | 60 | 119,711.78 | 89,893.74 | **`1.33x`** | 119,791.67 | 93,750.00 | 117,601.67 | 92,320.22 | 109,375.00 | 93,750.00 | 118.132 |
| `s06_figures` | synthetic | 60 | 61,828.01 | 51,088.79 | **`1.21x`** | 62,500.00 | 46,875.00 | 49,295.94 | 55,424.47 | 46,875.00 | 46,875.00 | 79.181 |
| `s07_small_edges` | synthetic | 60 | 2,715.51 | 2,929.79 | `0.93x` | 0.00 | 0.00 | 5,327.51 | 8,386.83 | 15,625.00 | 15,625.00 | 32.691 |
| `s08_adversarial_mixed` | synthetic | 60 | 107,131.09 | 136,048.98 | `0.79x` | 109,375.00 | 140,625.00 | 111,239.43 | 104,285.80 | 109,375.00 | 109,375.00 | 131.091 |
| **12-Batch Total / Max** | **all 12** | **643** | **1,808,065.30** | **1,480,747.51** | **`1.22x`** | **1,812,500.01** | **1,484,374.99** | **1,770,289.98** | **1,421,282.97** | **1,781,250.00** | **1,453,125.00** | **318.591** |

*Null-entry subprocess control (`python -P -s -B null_control.py`, median of 9 timed runs after 1 warmup): `15,625.00 us` OS tick CPU (`19,839.78 us` cycle CPU, `25.931 ms` wall).*

---

## 5. Formal Mathematical Soundness Proof of `v2`

Let $\mathcal{U} = \{0, \dots, U-1\}$ ($1 \le U \le 40$) and $\mathcal{S} = \{S_0, \dots, S_{M-1}\}$ ($1 \le M \le 64$, $S_i \subseteq \mathcal{U}$). We seek $\mathrm{OPT}(\mathcal{U}, \mathcal{S}) = \min \{|\mathcal{C}| : \mathcal{C} \subseteq \mathcal{S}, \bigcup_{S \in \mathcal{C}} S = \mathcal{U}\}$, or $-1$ if $\bigcup_{S \in \mathcal{S}} S \ne \mathcal{U}$. Empty subsets ($S_i = \emptyset$) and duplicate subsets never reduce $|\mathcal{C}|$, so initial deduplication of non-empty subsets preserves feasibility and $\mathrm{OPT}$.

### Proposition 1 (Fixpoint Pre-Reductions R1–R3)

1. **R1 — Bit-Parallel Unit-Force**: Let $\mathrm{once}$ denote elements appearing in $\ge 1$ active subset and $\mathrm{twice}$ denote elements appearing in $\ge 2$ active subsets. If $(\mathrm{once} \cap \mathrm{rem}) \ne \mathrm{rem}$, some element of $\mathrm{rem}$ is uncovered, so $\mathrm{OPT} = -1$. Otherwise, every element $e \in \mathrm{unique} = \mathrm{rem} \cap \mathrm{once} \setminus \mathrm{twice}$ belongs to a *unique* distinct subset $S_e \in \mathrm{rows}$. Every valid cover of $\mathrm{rem}$ must include the set $\mathcal{F} = \{S \in \mathrm{rows} : S \cap \mathrm{unique} \ne \emptyset\}$. Since $\mathrm{rows}$ is duplicate-free, each $S \in \mathcal{F}$ is counted once, adding $|\mathcal{F}|$ to `forced` and reducing the residual problem to $(\mathrm{rem} \setminus \bigcup_{S \in \mathcal{F}} S,\; \{S \cap \mathrm{rem}' : S \in \mathrm{rows}\} \setminus \{\emptyset\})$ preserves $\mathrm{OPT}$ exactly.
2. **R2 — 40-Bit Subset Dominance**: If $A, B \in \mathrm{rows}$ satisfy $A \subsetneq B$, any cover containing $A$ remains valid with cardinality $\le |\mathcal{C}|$ when $A$ is replaced by $B$. Removing $A$ preserves $\mathrm{OPT}$.
3. **R3 — 64-Bit Element Dominance**: For $e \in \mathrm{rem}$, let $\mathrm{col}(e) = \{i : e \in S_i\}$. If $u \ne v$ satisfy $\mathrm{col}(u) \subseteq \mathrm{col}(v)$, then every subset covering $u$ also covers $v$. Keeping one witness element per identical column mask ($\mathrm{col}(u) = \mathrm{col}(v)$) and removing every $v$ strictly dominated by an earlier witness $u$ ($\mathrm{col}(u) \subsetneq \mathrm{col}(v)$) ensures every valid cover of $\mathrm{rem}'$ covers $u$ and hence automatically covers $v$. Iterating R1–R3 to a fixpoint therefore preserves $\mathrm{OPT}$.

### Proposition 2 (Bipartite Connected-Component Additivity & Bijective Compaction)

Consider the incidence bipartite graph between surviving elements $\mathrm{rem}$ and surviving subsets $\mathrm{rows}$. If its connected components are $(\mathcal{U}_1, \mathcal{R}_1), \dots, (\mathcal{U}_q, \mathcal{R}_q)$, no subset in $\mathcal{R}_a$ intersects $\mathcal{U}_b$ for $a \ne b$. Hence any cover $\mathcal{C}$ partitions disjointly as $\mathcal{C} = \bigsqcup_{c=1}^q (\mathcal{C} \cap \mathcal{R}_c)$ where $\mathcal{C} \cap \mathcal{R}_c$ covers $\mathcal{U}_c$, yielding $\mathrm{OPT}(\mathrm{rem}, \mathrm{rows}) = \sum_{c=1}^q \mathrm{OPT}(\mathcal{U}_c, \mathcal{R}_c)$. Within each component, permuting $\mathcal{U}_c$ bijectively onto $\{0, \dots, u-1\}$ in ascending order of conflict neighborhood size $|\mathrm{adj}(e)| = |\bigcup_{S \ni e} S|$ is an isomorphism of set systems.

### Proposition 3 (Constructive Upper Bounds & 0/1-Slack Partition Probe)

Every greedy cover (`c1`, `c2`, `c3`) terminates only when `uncov == 0`, producing subsets from `rows` whose union equals `full_comp`.
- In `strip_redundant`, subset $i$ is dropped only when $(\mathrm{kept\_or} \mid \mathrm{suff}[i]) = \mathrm{full\_comp}$, where $\mathrm{kept\_or}$ is the union of already-retained prefix subsets and $\mathrm{suff}[i]$ is the union of undecided suffix subsets; inductively, the retained subsets still cover `full_comp`.
- In `2-for-1` swap, pair $(i, j)$ is replaced by $R \in \mathrm{rows}$ only when $R \supseteq \mathrm{full\_comp} \setminus \mathrm{other\_union}$, ensuring $\mathrm{other\_union} \cup R = \mathrm{full\_comp}$ with strictly smaller cardinality.
- In the 192-node 0/1-slack probe, every recursive transition selects an actual row $S \in \mathrm{rows}$ covering an uncovered element $b_0 \in \mathrm{rem\_uncov}$ (hence distinct from all previously selected rows on the path) and updates $\mathrm{rem\_uncov} \leftarrow \mathrm{rem\_uncov} \setminus S$. Thus `ub` is updated only upon constructive exhibition of a valid cover, guaranteeing $\mathrm{OPT} \le \mathrm{ub}$.

### Proposition 4 (Admissibility of Static Volume, Conflict-Packing, and Hybrid IS+TopSum Lower Bounds)

At any search state `(uncovered, avail, budget)`:
1. **Static Volume Bounds**: Because `rows` are ordered with $\mathrm{orig\_sz}[0] \ge \mathrm{orig\_sz}[1] \ge \dots$, the lowest active bit `avail & -avail` achieves $\max_{r \in \mathrm{avail}} |S_r|$. Any $k \le \mathrm{budget}$ rows in `avail` cover at most $\mathrm{sz\_of\_bit}[\mathrm{avail} \ \& \ -\mathrm{avail}] \cdot \mathrm{budget}$ elements and at most $\mathrm{prefix\_sz}[\mathrm{budget}] = \sum_{j=0}^{\mathrm{budget}-1} \mathrm{orig\_sz}[j]$ elements.
2. **Conflict-Packing Independent-Set Bound**: Constructing $I \subseteq \mathrm{uncovered}$ by repeatedly picking $b \in p$ and updating $p \leftarrow p \setminus \mathrm{adj\_bit}[b]$ guarantees that for distinct $u, v \in I$, $v \notin \bigcup_{S \ni u} S$, so no row in `rows` contains both $u$ and $v$. Thus the covering column sets $C_u = \mathrm{col\_bit}[u] \cap \mathrm{avail}$ ($u \in I$) are pairwise disjoint, forcing every valid cover to have size $\ge |I|$.
3. **Early-Stop TopSum & Hybrid IS+TopSum Bound**: For any valid cover $\mathcal{C} \subseteq \mathrm{avail}$ of `uncovered` with $|\mathcal{C}| \le \mathrm{budget}$, subadditivity gives $|\mathrm{uncovered}| \le \sum_{r \in \mathcal{C}} |S_r \cap \mathrm{uncovered}|$. Because `avail` is scanned in descending order of static size $|S_r| \ge |S_r \cap \mathrm{uncovered}|$, halting once $|S_r|$ cannot exceed the current minimum of the running top-$B$ multiset yields the exact maximum $B$-sum when `< need_cnt`. Furthermore, for the conflict-independent set $I = \{b_1, \dots, b_q\}$ ($q \le \mathrm{budget}$), let $r^*(u) \in C_u$ maximize $g(r) = |S_r \cap \mathrm{uncovered}|$ over $r \in C_u$ with value $g^*(u)$, and let $\mathrm{excl} = \{r^*(u) : u \in I\}$ ($q$ distinct rows since $\{C_u\}_{u \in I}$ are pairwise disjoint). For each $u \in I$, $\mathcal{C}$ contains $\ge 1$ row from $C_u$:
   - If $r^*(u) \in \mathcal{C}$, assign $r^*(u)$ as $u$'s witness (gain $g^*(u)$); any other row of $\mathcal{C} \cap C_u$ lies in $C_u \setminus \{r^*(u)\} \subseteq \mathrm{avail} \setminus \mathrm{excl}$.
   - If $r^*(u) \notin \mathcal{C}$, pick any $r(u) \in \mathcal{C} \cap C_u$ as $u$'s witness (gain $g(r(u)) \le g^*(u)$); every remaining row of $\mathcal{C} \cap C_u$ also lies in $C_u \setminus \{r^*(u)\} \subseteq \mathrm{avail} \setminus \mathrm{excl}$.

   In all cases, the $q$ witnesses contribute at most $\sum_{u \in I} g^*(u) = \mathrm{sum\_i}$, and all $|\mathcal{C}| - q \le \mathrm{budget} - q$ remaining rows of $\mathcal{C}$ belong to $\mathrm{avail} \setminus \mathrm{excl}$. Hence $|\mathrm{uncovered}| \le \mathrm{sum\_i} + \mathrm{TopSum}(\mathrm{avail} \setminus \mathrm{excl},\; \mathrm{budget} - q)$ is 100% admissible.

### Proposition 5 (Cascading Unit Forces, Dead-Set Stripping, Pool-Monotone `fail_tt`, and Projected-Dominance Sibling Skip)

1. **Cascading Batched Unit Forces & `avail = rel`**: Let $\mathrm{rel} = \bigcup_{b \in \mathrm{uncovered}} (\mathrm{col\_bit}[b] \cap \mathrm{avail})$. Every row in $\mathrm{avail} \setminus \mathrm{rel}$ has $S_r \cap \mathrm{uncovered} = \emptyset$ and can never help cover `uncovered`, so replacing `avail` by `rel` preserves feasibility for every budget. Likewise, any row $r$ that is the unique member of $\mathrm{col\_bit}[b] \cap \mathrm{avail}$ for some $b \in \mathrm{uncovered}$ must appear in every valid cover of `uncovered` from `avail`, so `(uncovered, avail, budget)` is feasible if and only if `(uncovered \ cov, rel ^ forced_bits, budget - |forced_bits|)` is feasible.
2. **Pool-Monotone `fail_tt` Soundness**: Suppose `fail_tt[U]` records `(B_old, R_old)` only when `(U, R_old, B_old)` is proven infeasible. At any future state `(U, avail_new, B_new)` with relevant pool $R_{\mathrm{new}} = \bigcup_{b \in U} (\mathrm{col\_bit}[b] \cap \mathrm{avail\_new})$, if $B_{\mathrm{new}} \le B_{\mathrm{old}}$ and $(R_{\mathrm{new}} \setminus R_{\mathrm{old}}) = \emptyset$ ($R_{\mathrm{new}} \subseteq R_{\mathrm{old}}$), any cover $\mathcal{C} \subseteq R_{\mathrm{new}}$ of $U$ with $|\mathcal{C}| \le B_{\mathrm{new}}$ would also satisfy $\mathcal{C} \subseteq R_{\mathrm{old}}$ and $|\mathcal{C}| \le B_{\mathrm{old}}$, a contradiction. Retaining the dominant certificate (`B_new > B_old`, or equal budget with larger `R`) preserves soundness across both sibling exclusions and ascending IDA* iterations.
3. **Sibling Exclusion & Projected-Dominance Skip**: Every valid cover of `uncovered` must contain at least one candidate $r \in \mathrm{best\_cands} = \mathrm{col\_bit}[u^*] \cap \mathrm{avail}$. Once candidate $r_1$ fails against $\mathrm{avail} \setminus \{r_1\}$, no valid cover of `uncovered` of size $\le \mathrm{budget}$ from `avail` contains $r_1$, so $r_1$ may be permanently excluded (`avail_cur ^= rb_1`) for all subsequent siblings. Moreover, if a later sibling $r_2$ satisfies $(S_{r_2} \cap \mathrm{uncovered}) \subseteq (S_{r_1} \cap \mathrm{uncovered})$, any valid cover $\mathcal{C} \subseteq \mathrm{avail\_cur}$ containing $r_2$ would yield $(\mathcal{C} \setminus \{r_2\}) \cup \{r_1\} \subseteq \mathrm{avail}$ of identical size covering `uncovered` and containing $r_1$—contradicting $r_1$'s refutation. Hence $r_2$ can neither participate in a valid cover at this branch nor in any subsequent sibling's cover, proving both the recursive skip of $r_2$ and its permanent exclusion from `avail_cur`.

Because IDA* tests `budget = lb, lb + 1, ..., ub - 1` in strictly ascending order with 100% admissible lower bounds and constructive upper bound `ub`, the first `budget` returning `True` (or `ub` if all smaller budgets return `False`) equals the exact minimum cover size $\mathrm{OPT}$.
