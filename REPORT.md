# Maximum Flow Blitz: Fastest Exact Min-Cut Solver — Verification & Engineering Report

## 1. Competition Contract, Execution Scope & Swarm Provenance

- **Competition**: Maximum Flow Blitz: Fastest Exact Min-Cut Solver (ID suffix `c699727b`)
- **Format & Runtime**: `program/v1`, `python3.13` (locally verified on CPython `3.13.16`, pure Python standard library, top-level `import os` only, lazy `import sys` strictly inside the `stdin` fallback branch)
- **I/O Contract**: Reads all `*.in` batch files from `MAKEFUN_INPUT_DIR` (defaulting to `/input`) and writes matching `*.out` files to `MAKEFUN_OUTPUT_DIR` (defaulting to `/output`), with `stdin -> stdout` fallback when the input directory does not exist.
- **Problem Bounds**: Directed capacitated networks with `1 <= T <= 64` cases per batch file, `2 <= N <= 600` vertices, `0 <= M <= 10,000` directed arcs, `0 <= S, D < N` (`S != D`), integer capacities `0 <= cap <= 10^9` (exact arbitrary-precision integer answers exceeding `2^32`, tested up to `227,999,982,085`), permitting self-loops, zero-capacity arcs, parallel arcs, antiparallel arcs, and disconnected terminals.
- **Scoring & Sandbox Envelope**: Exact token match on every network; `2,000 ms` per-file wall cap; `1 CPU / 1024 MB RAM / 64 PIDs`; primary timing metric `cpu_us` measured as trimmed mean of `5` timed runs after `1` warmup run net of null control, subject to the `1.15x` wall/CPU ratio rule and `1 MiB` repository size cap.
- **Schedule & Scope**:
  - `opensAt` = `publishedAt` = `2026-12-18T11:48:57Z`
  - `deadline` = `2026-12-28T05:00:00Z`
  - **Execution Scope (PRE-RUN ONLY)**: Entry fee is `$1.75`; this workflow ran strictly locally and offline on a single CPU core (`MAKEFUN_OFFLINE=1`, `UV_THREADPOOL_SIZE=1`, `OMP_NUM_THREADS=1`, `PYTHONDONTWRITEBYTECODE=1`, `python -P -s -B`). Zero network access, zero registration, zero submission, and zero payment occurred.
- **Official Kit Digests**:
  - `bundle_sha256`: `a2ab7103e64347b9790817cc144bd72c23901df5d551d16a0bedc39d70fdc398`
  - `scorer_sha256`: `79a9a1f6b243502341af3edbb09c787d59cc984f04dc9fd8f8bcb25c0fdbd0dc`
  - `dataset_sha256` (public dev examples): `e71af7d831b5176a436bb227dcb1e6803605d62c4271c8be26f61edabc5c8324`

### 8-Member Swarm Roster (`maxflow-blitz-helium-race-b`, Pipeline Template B)

| Member | Model | Role & Isolation Boundary |
|---|---|---|
| `coordinator` | `Gemini Carbon (High)` (`gemini-4-carbon-high`) | Headless 4-Phase Coordinator & Sealed Blind Key Custodian |
| `racer-1..4` | `Gemini Helium (High)` (`gemini-helium-high`) | 4 Tool-Isolated Solver Route Authors (zero file, shell, or board access) |
| `builder` | `Gemini Helium (High)` (`gemini-helium-high`) | Blind Single-Core Dual-Certificate Arena Builder (`352` nets, seed `20261226`) & `v1` Deployer |
| `verifier` | `Gemini Neon (XHigh)` (`gemini-4-neon-xhigh`) | Blind Independent Verifier, Anti-Overfit Auditor (`240` nets, seed `99182736`), `v1 -> v2` Stitch Engineer & Report Author |
| `verifier-2` | `Gemini Neon (XHigh)` (`gemini-4-neon-xhigh`) | Surgical Phase-3.5 HLPP Relabel `O(1)` Early-Exit & Dinic Terminal Compaction Pass & Final Audit |

---

## 2. Four Isolated Routes, Sealed Blind Key & Cross-Suite Evaluation (`592` Certified Networks)

To eliminate attribution bias, `builder` and `verifier` evaluated anonymized candidates `C01..C04` without viewing author identities. The sealed blind derangement key was revealed only after all blind reruns, anti-overfit benchmarks, and `v1 -> v2` verification completed:

| Blind ID | Author | Model | Algorithmic Route | Bytes / Lines | Static Hygiene |
|---|---|---|---|---:|---|
| `C01` | `racer-2` | `Gemini Helium (High)` | Route 2: Phase-1 Highest-Label Push-Relabel (HLPP) with height-bucket stacks `0..N-1`, gap relabeling & periodic Reverse-BFS global relabeling (`2*N`) | `8,719` / `281` | Clean (`import os` only) |
| `C02` | `racer-4` | `Gemini Helium (High)` | Route 4: 1-hop (`S->D`) + 2-hop (`S->v->D`) exact pre-flow reduction + `S`/`D` vertex-capacity capping + adaptive 2-stage high-capacity trunk Dinic | `8,804` / `289` | Clean (`import os` only) |
| `C03` | `racer-1` | `Gemini Helium (High)` | Route 1: Flat-array Reverse-BFS Sink-to-Source Dinic with undirected-pair coalescing & iterative multi-path Karzanov node-budget blocking flow (**Phase 2 `v1` Winner**) | `6,438` / `218` | Clean (`import os` only) |
| `C04` | `racer-3` | `Gemini Helium (High)` | Route 3: Continuous-retreat Improved Shortest Augmenting Path (ISAP) with single Reverse-BFS init, running stack bottleneck & instant `gap[old_d] == 0` exit | `6,293` / `212` | Clean (`import os` only) |

### Dual-Certified Benchmark Suites (`21` Batches / `592` Networks Total)

Every network in both synthetic suites and all three official dev batches was independently verified by a Max-Flow = Min-Cut strong-duality oracle checking primal edge capacity bounds (`0 <= f(e) <= cap(e)`), strict flow conservation at all `v not in {S, D}`, and exact equality between total flow value and residual `S`-reachable cut capacity.

1. **Arena Suite (`13` batches, `352` networks, seed `20261226`)**: `3` official batches (`ex1-brief`: 2, `ex2-edges`: 10, `p1-practice`: 18) + `10` synthetic batches (`syn01_sparse`..`syn10_bounds64`: 322 networks; `59` zero answers, `32` answers `>= 2^32`, max `217,999,980,815`).
2. **Fresh-Seed Anti-Overfit Suite (`8` batches, `240` networks, seed `99182736`)**: `ao01_max_sparse` (26), `ao02_max_dense` (25), `ao03_unit_bipartite_hard` (25), `ao04_deep_layered_backdecoys` (25), `ao05_adv_bidir_grids` (25; `24x25`/`20x30`/`15x40` bidirectional grids with staggered bottleneck ribs forcing avg `37.24` / max `47` Dinic BFS phases), `ao06_untidy_extremes` (25; 40% unreachable `D`, `M=0`, `S=N-1, D=0`, `cap=0` swamps, heavy parallel/antiparallel duplicates), `ao07_giant_diamonds_overflow` (25; `10^9` diamond chains with `1`-cap bridges + overflow diamonds up to `227,999,982,085`), `ao08_series_ties_bounds64` (64; equal-min-cut series, narrow-bridge dense halves, exact `N=600, M=10,000` max-bound networks). Total: `19` zero answers, `18` answers `>= 2^32`.

### Single-Core Candidate Comparison (`1` Warmup + `5` Timed Rounds Trimmed Mean, Net of Null Control)

All four routes achieved **`592/592` (`100.0%`)** exact token matches across all `21` batches with zero failures and zero timeouts.

#### A. Arena Suite (`13` Batches / `352` Networks — Builder Run vs. Independent Verifier Rerun)

| Candidate (Author) | Exact | Builder In-Proc CPU / Wall (ms) | Builder Subproc Net CPU / Wall (ms) | Verifier Rerun In-Proc CPU / Wall (ms) | Verifier Rerun Subproc Net CPU / Wall (ms) | Verifier Worst Batch Raw Wall (ms) |
|---|---:|---:|---:|---:|---:|---:|
| `C03` (`racer-1`, `v1`) | `352/352` | `854.2 / 854.3` | **`760.4 / 795.8`** | `817.7 / 822.9` | **`750.0 / 756.4`** | `184.3` |
| `C01` (`racer-2`) | `352/352` | `911.5 / 940.5` | `786.5 / 842.2` | `921.9 / 926.0` | `776.0 / 797.1` | `192.0` |
| `C04` (`racer-3`) | `352/352` | `963.5 / 967.5` | `817.7 / 870.9` | **`791.7 / 797.5`** | `796.9 / 817.5` | **`178.6`** |
| `C02` (`racer-4`) | `352/352` | `1067.7 / 1069.4` | `916.7 / 957.5` | `974.0 / 1001.4` | `890.6 / 916.4` | `186.4` |

*(Null control subprocess trimmed mean raw CPU = `0.000 ms`, raw wall = `333.819 ms` builder / `341.672 ms` verifier rerun.)*

#### B. Fresh-Seed Anti-Overfit Suite (`8` Batches / `240` Networks, Seed `99182736`)

| Candidate (Author) | Exact | In-Proc CPU (ms) | In-Proc Wall (ms) | Subproc Net CPU (ms) | Subproc Net Wall (ms) | Worst Batch Raw Wall (ms) |
|---|---:|---:|---:|---:|---:|---:|
| `C01` (`racer-2`) | `240/240` | **`1421.9`** | **`1430.2`** | **`1255.2`** | **`1277.8`** | **`285.2`** |
| `C03` (`racer-1`, `v1`) | `240/240` | `1572.9` | `1600.8` | `1494.8` | `1540.0` | `371.4` |
| `C02` (`racer-4`) | `240/240` | `1859.4` | `1870.6` | `1760.4` | `1782.4` | `404.4` |
| `C04` (`racer-3`) | `240/240` | `2010.4` | `2011.2` | `1875.0` | `1930.0` | `635.1` |

*(Null control subprocess trimmed mean raw CPU = `0.000 ms`, raw wall = `199.198 ms`.)*

---

## 3. Blind Review Judgment & `v1` Phase-Level Hotspot Diagnosis

### Independent Blind Judgment (Judgment Only — `v1` Baseline Retained)

- **Retained Submission Baseline**: Per Phase 3 protocol, `builder`'s Phase-2 `v1` winner (`C03 = racer-1`) was retained as the `main.py` architectural baseline (no wholesale candidate replacement).
- **Regime Complementarity Discovered Across 592 Networks**:
  - **`C03` (`racer-1`, Reverse-BFS Dinic)** dominates low-to-moderate phase topologies (`1..11` BFS phases): sparse random (`syn01`/`ao01`), dense (`syn02`/`ao02`), unit bipartite (`syn03`/`ao03`), series ties & narrow bridges (`syn08`/`ao08`), outperforming `C01` by `14%–59%` on those batches.
  - **`C01` (`racer-2`, Phase-1 HLPP)** decisively outperforms every augmenting-path solver on high-phase and deep-diameter networks: bidirectional grids (`syn05`: `65.8` vs `163.5 ms`, **2.49x**; `ao05`: `169.1` vs `364.1 ms`, **2.15x**), deep layered graphs with `10^9` backward decoys (`ao04`: `204.1` vs `293.5 ms`, **1.44x**), and multi-phase `10^9` diamond chains with `1`-cap bridges (`ao07`: `155.5` vs `227.1 ms`, **1.46x**).
  - **`C02` (`racer-4`, Pre-Flow + Scaled Dinic)** contributes exact `O(N)` 1-hop `S->D` and 2-hop `S->v->D` terminal reduction plus vertex-capacity capping, but pays heavy per-edge overhead for maintaining two dicts (`fwd`/`rev`), per-edge `out_int`/`in_int` accumulators, and 2-stage capacity-scaling sweeps.
  - **`C04` (`racer-3`, ISAP)** is competitive on short-path arena batches (`791.7 ms` in-proc rerun) but suffers severe retreat thrashing on adversarial multi-rib grids (`635.1 ms` worst batch on `ao05`).

### `v1` (`C03`) 21-Batch Hotspot Breakdown

Single-core phase profiling of `v1` across all `21` batches (`592` networks, `2,290.3 ms` profiled total) isolated four distinct bottlenecks:

| Phase | Time (ms) | Share | Primary Cause in `v1` (`C03`) |
|---|---:|---:|---|
| Graph Build (`edge_map` + `to`/`cap`/`adj`) | `791.7` | `34.6%` | `3*M` Python `it()` calls, dict-hashing `S->v`/`u->D` arcs, and `6` list appends per unique undirected edge |
| Blocking-Flow DFS | `708.8` | `31.0%` | 4-array iterative stack bookkeeping (`st_u/st_e/st_bud/st_rem`), scanning `adj[u]` at `dist == 1`, and 17–53 phases on grids/diamonds |
| Reverse BFS | `658.8` | `28.8%` | Repeated `15–53` full Reverse BFS sweeps on grids/diamonds/deep decoys (`ao05` `189.2 ms`, `ao07` `100.5 ms`, `ao04` `90.2 ms`, `ao01` `87.1 ms`) |
| Tokenization & Parsing | `131.1` | `5.7%` | Python-loop `map(int, tokens).__next__` invocation overhead |
| **Total (`21` batches)** | **`2,290.3`** | **`100.0%`** | |

---

## 4. Substantive `v1 -> v2` Multi-Route Stitch & CPython 3.13 Optimization

Building directly on the `v1` (`racer-1`) baseline, `v2` synthesizes the strongest mathematical techniques from `racer-1` (`C03`), `racer-4` (`C02`), and `racer-2` (`C01`) with CPython 3.13-specific hot-loop engineering:

1. **C-Speed Bulk Parsing & Raw Binary Descriptor I/O**:
   - Replaces `3*M` Python `it()` calls with bulk C-level `nums = list(map(int, data.split()))` and strided `zip(nums[p:e:3], nums[p+1:e:3], nums[p+2:e:3])` edge iteration.
   - Replaces Python buffered file wrappers with loop-safe raw binary `os.open` / `os.read` / `os.write` / `os.close` using `getattr(os, "O_BINARY", 0)`.
2. **Decoupled Terminal Arrays + Exact 1-Hop & 2-Hop Pre-Flow Push + `S`-Out Vertex Capping (from `racer-4` / `C02`, refined)**:
   - Drops `c <= 0`, self-loops, `v == s`, and `u == t`; accumulates 1-hop `S -> D` directly into `base_flow`; stores `S -> v` and `u -> D` in flat `O(N)` arrays `s_cap[v]` and `t_cap[u]` completely outside the internal residual graph (zero hashing, zero terminal entries in internal adjacency tables).
   - Executes exact 2-hop `S -> v -> D` pre-flow push in `O(N)`, making `s_cap[v]` and `t_cap[v]` mutually exclusive (`dist(S, D) >= 3` guaranteed).
   - Caps `s_cap[v]` against `sum(g[v].values())` in `O(deg(S-neighbors))` (avoiding `O(M)` inner-loop accumulators), prunes isolated `S`/`D` endpoints with empty internal adjacency, and exits immediately when `s_sum == 0 or t_sum == 0`.
3. **Per-Vertex Dictionary Residual Graph `g[u][v] = cap`**:
   - Eliminates `edge_map` key packing and 6-append parallel array construction while natively coalescing parallel and antiparallel edge pairs, cutting graph-build overhead substantially in CPython 3.13.
4. **Stage-1 Streamlined Reverse-BFS Dinic (from `racer-1` / `C03`, refined)**:
   - Reverse BFS seeds directly at `dist = 1` from active `t_nodes` (`t_cap[u] > 0`), uses C-level `for v in q:` growing-list iteration, and truncates at `stop_d` once the nearest active `s_node` is reached.
   - Includes a zero-stack flat loop for `stop_d == 2` (3-hop `S -> u -> v -> D` phases) and recursive CPython 3.13 dict-iterator DFS with `du == 2` direct-to-`t_cap` absorption (never pushing `dist == 1` vertices) and `dist[u] = -1` dead-vertex cutoff.
5. **Exact Adaptive Handoff to Stage-2 Phase-1 HLPP (from `racer-2` / `C01`, refined)**:
   - When `phases >= 8 or (phases >= 1 and stop_d >= 16)`, hands the exact residual graph `(g, s_cap, t_cap)` directly to Phase-1 HLPP. Because `v -> S` and `D -> u` reverse arcs are never traversed in either Dinic or Phase-1 HLPP, decoupling `S` and `D` preserves 100% exactness by the Residual Graph Theorem.
   - Incorporates tight valid-height ceiling `n_lim = n - 1` (no simple `S`-avoiding path to `D` exceeds length `N - 2`), `O(1)` `hu == 1` direct `t_cap[u]` sink drain without adjacency scans, instant `ex_t >= rem_t` sink-saturation exit, gap relabeling with stale-bucket clearing, `cur[u] = min_idx` relabel current-arc jump, and periodic Reverse-BFS global relabeling (`gr_limit = 2*N`).
6. **Phase-3.5 Surgical Hot-Loop Refinement (`verifier-2`)**:
   - In Stage-2 HLPP relabel scans, breaks in `O(1)` the instant a residual neighbor satisfies `hv == hu` (provably minimal under the push-relabel height invariant `h[v] >= hu`), eliminating redundant tail scans on high-degree vertices.
   - In Stage-1 Reverse-BFS Dinic (both `stop_d == 2` fast path and general phases), compacts `t_nodes` and `s_nodes` after each blocking-flow phase when `rem_s` and `rem_t` remain positive, avoiding repeated scans of depleted terminal neighbors across subsequent Dinic phases and Stage-2 HLPP handoff.

### Artifact Digests (`v1` vs `v2`)

| Version | File | SHA-256 | Bytes | Lines |
|---|---|---|---:|---:|
| `v1` baseline (`C03 = racer-1`) | `main.py` (pre-edit) | `CF9994E6321AC60C5875336149A8818DBF993B27838A21875118C49A52E4218B` | `6,438` | `218` |
| `v2` multi-route stitch + Phase-3.5 refinement | `main.py` (final) | `089349A405E855774F559A3E5313D9865EF5EC09B58DAC839A3A83CF0AC49524` | `20,029` | `573` |

---

## 5. Head-to-Head Single-Core `v1` vs `v2` Performance (`21` Batches / `592` Networks)

### Aggregate Summary (`1` Warmup + `5` Timed Rounds Trimmed Mean, Net of Null Control)

| Metric | `v1` Baseline | `v2` Multi-Route Stitch | Speedup | Reduction |
|---|---:|---:|---:|---:|
| Exact Networks Passed | `592 / 592` | `592 / 592` | — | `100.0%` exact |
| In-Process Pure CPU (`21` batches) | `2854.167 ms` | **`1713.542 ms`** | **`1.6657x`** | **`-39.96%`** |
| In-Process Pure Wall (`21` batches) | `2879.886 ms` | **`1716.080 ms`** | **`1.6782x`** | **`-40.41%`** |
| Subprocess Net CPU (`21` batches) | `2296.875 ms` | **`1572.917 ms`** | **`1.4603x`** | **`-31.52%`** |
| Subprocess Net Wall (`21` batches) | `2349.723 ms` | **`1699.906 ms`** | **`1.3823x`** | **`-27.66%`** |
| Arena `13` Batches Net CPU / Wall | `760.4 / 774.1 ms` | **`536.5 / 594.2 ms`** | **`1.4175x` / `1.3027x`** | `-29.5%` / `-23.2%` |
| Anti-Overfit `8` Batches Net CPU / Wall | `1546.9 / 1567.5 ms` | **`1052.1 / 1091.9 ms`** | **`1.4703x` / `1.4355x`** | `-32.0%` / `-30.3%` |
| Worst Single Batch Raw Wall (`2,000 ms` cap) | `385.202 ms` | **`243.042 ms`** | **`1.5849x`** | **`-36.91%`** (`<12.2%` of cap) |

*(Null control across `21` batches: raw CPU = `0.000 ms`, raw wall = `523.905 ms`, worst single raw wall = `56.746 ms`.)*

### Per-Batch Breakdown (`21` Batches / `592` Certified Networks)

| Batch | Suite | Nets | `v1` In-Proc Wall (ms) | `v2` In-Proc Wall (ms) | In-Proc Speedup | `v1` Subproc Raw CPU (ms) | `v2` Subproc Raw CPU (ms) | `v1` Subproc Raw Wall (ms) | `v2` Subproc Raw Wall (ms) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `ex1-brief` | Official | 2 | 0.031 | 0.027 | 1.15x | 0.0 | 0.0 | 28.6 | 31.4 |
| `ex2-edges` | Official | 10 | 0.056 | 0.051 | 1.10x | 0.0 | 0.0 | 26.3 | 32.2 |
| `p1-practice` | Official | 18 | 40.153 | 28.899 | 1.39x | 41.7 | 20.8 | 63.9 | 57.7 |
| `syn01_sparse` | Arena | 28 | 148.769 | 112.851 | 1.32x | 125.0 | 99.0 | 150.1 | 123.5 |
| `syn02_dense` | Arena | 24 | 92.709 | 66.022 | 1.40x | 93.8 | 62.5 | 110.5 | 93.1 |
| `syn03_unit_bipartite` | Arena | 30 | 116.961 | 80.500 | 1.45x | 88.5 | 67.7 | 119.2 | 101.7 |
| `syn04_long_layered` | Arena | 28 | 76.049 | 58.201 | 1.31x | 62.5 | 46.9 | 87.4 | 82.6 |
| `syn05_bidir_grids` | Arena | 24 | 183.044 | **58.144** | **3.15x** | 140.6 | **57.3** | 167.5 | **87.1** |
| `syn06_untidy` | Arena | 36 | 9.883 | 5.974 | 1.65x | 5.2 | 15.6 | 36.8 | 36.2 |
| `syn07_large_diamonds` | Arena | 28 | 81.338 | **41.714** | **1.95x** | 57.3 | 46.9 | 86.3 | 71.0 |
| `syn08_ties_bridges` | Arena | 28 | 90.355 | 55.080 | 1.64x | 67.7 | 62.5 | 94.0 | 83.0 |
| `syn09_mixed` | Arena | 32 | 56.265 | 37.482 | 1.50x | 46.9 | 31.3 | 66.8 | 63.0 |
| `syn10_bounds64` | Arena | 64 | 46.643 | 30.680 | 1.52x | 31.3 | 26.0 | 61.6 | 56.5 |
| `ao01_max_sparse` | Anti-Overfit | 26 | 319.874 | 233.404 | 1.37x | 244.8 | 203.1 | 272.8 | 235.1 |
| `ao02_max_dense` | Anti-Overfit | 25 | 192.836 | **103.344** | **1.87x** | 140.6 | 109.4 | 164.6 | 135.6 |
| `ao03_unit_bipartite_hard` | Anti-Overfit | 25 | 223.292 | **129.662** | **1.72x** | 156.3 | 114.6 | 186.8 | 149.4 |
| `ao04_deep_layered_backdecoys` | Anti-Overfit | 25 | 381.978 | **218.640** | **1.75x** | 291.7 | 203.1 | 315.6 | 233.0 |
| `ao05_adv_bidir_grids` | Anti-Overfit | 25 | 409.475 | **170.377** | **2.40x** | 343.8 | **161.5** | 372.8 | **186.2** |
| `ao06_untidy_extremes` | Anti-Overfit | 25 | 15.720 | 12.202 | 1.29x | 15.6 | 15.6 | 42.9 | 43.7 |
| `ao07_giant_diamonds_overflow` | Anti-Overfit | 25 | 246.660 | **153.849** | **1.60x** | 229.2 | 140.6 | 256.0 | 174.6 |
| `ao08_series_ties_bounds64` | Anti-Overfit | 64 | 134.602 | 97.287 | 1.38x | 125.0 | 104.2 | 154.7 | 133.0 |

Every single one of the `21` batches improves in pure solver wall time under `v2` (`1.10x` to `3.15x` per batch), with zero regressions on any regime.

---

## 6. Official Local Grader, Determinism, Fallbacks & Hygiene Audit

1. **Official `grade-local` Verification (`--driver process --worktree --json`)**:
   - **`v1` Independent Rerun**: `100 / 100` (`3/3`: `ex1-brief` `34/34`, `ex2-edges` `33/33`, `p1-practice` `33/33`), `valid = true`, `l1.reproduced = true`, `result_sha256 = 7472f82895b76d25120d56640c24a5951c9d4052eadae0249bd483ca81f4b85c`.
   - **`v2` Final Verification (Post Phase-3.5 Refinement)**: **`100 / 100`** (`3/3`: `ex1-brief` `34/34`, `ex2-edges` `33/33`, `p1-practice` `33/33`), `valid = true`, `l1.reproduced = true`, `snapshot_sha256 = a05cc006191ace3da6c10c15576b96836cd0174e247aa93f64d65233ee3faaa5`, `result_sha256 = 666558f2fdef76adb5eaf9a6075b9c7f7c592c66df096b8ac1e8ca9eba12e17f`.
2. **Dual-Run Byte-for-Byte Determinism**: Two independent subprocess runs of `v2` across all `21` batches produced byte-identical outputs (`21/21` SHA-256 matches; combined output SHA-256 `DE285DCD3212984C0814A6F1287948148448B6382C7E7F4979F852A7CA09F736`).
3. **I/O Fallback Verification**:
   - Default directory fallback (`/input` -> `/output`) verified when `MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR` are unset.
   - `stdin -> stdout` fallback verified via fresh subprocess with environment overrides unset (`rc = 0`, empty `stderr`, exact output tokens).
4. **Static AST, Sandbox & Desensitization Hygiene**:
   - AST inspection confirms strictly `import os` at top level and lazy `import sys` only inside the `stdin` fallback branch.
   - Zero native FFI modules, dynamic extension loaders, shared-library references, network imports, or multiprocessing/threading primitives.
   - MIT `LICENSE` verified (`SPDX-License-Identifier: MIT`).
   - Submission directory contains strictly three clean files (`LICENSE`, `REPORT.md`, `main.py`), well under the `1 MiB` repository cap, with zero bytecode caches, scratch files, OS paths, usernames, handles, or sensitive tokens.
