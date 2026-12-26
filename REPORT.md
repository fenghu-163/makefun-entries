# Masyu Blitz: Engineering, Verification & Optimization Report

## 1. Official Contract Summary & Open-Window Verification

- **Competition**: `Masyu Blitz: Fastest Exact Pearl-Loop Solver` (`u-bryanphan-masyu-blitz-fastest-exact-pearl-loop-76e7f00e`)
- **Open Window**: `opensAt = publishedAt = 2026-12-26T02:19:27Z`, `deadline = 2027-01-04T18:00:00Z` (verified open; final phase `2027-01-04T18:00:00Z` to `2027-01-04T22:00:00Z`)
- **Official Kit Integrity**: `bundle_sha256 = 05123026ca4f3690f99517aadcbf10e5805ab4c4671c5016a23052f7da82e1fd` (19/19 manifest files verified read-only; dev pack `input_sha256 = 34ab16ff3a67b1ff146edb5c2d72aafcd97406b099c6498365f96344576cdb6e`, `reference_sha256 = 36e847f06529f324f07c5b84fe9c13c8229bb7a00713ceb427806558fd7395a0`)
- **Runtime & Sandbox Contract**:
  - Pure Python 3.13 (`python3.13 -P -s main.py`), standard library only, offline source text `<= 1 MiB` (`1,048,576` bytes), 1 CPU, 1024 MB RAM, `<= 64` processes, no network, no compiled/binary/minified/generated/lock artifacts, and zero dynamic native loaders (`ctypes`, `_ctypes`, `cffi`, `ExtensionFileLoader`, `create_dynamic`, or `.so` strings).
  - I/O contract: read `/input/<id>.in` (or `MAKEFUN_INPUT_DIR`) and write deterministic UTF-8 lines to `/output/<id>.out` (or `MAKEFUN_OUTPUT_DIR`), with a standard-input fallback when no input directory is present. Two independent runs must produce byte-for-byte identical outputs.
  - Input stream format: one or more concatenated inputs to EOF, with no blank separator lines; each block begins with `T` (`1 <= T <= 32`), followed by `T` puzzles each specifying `R C` (`4 <= R, C <= 7`) and `R` lines of `C` characters in `{'.', 'W', 'B'}`.
  - Output format: `2R - 1` lines per puzzle in stream order with no blank lines — first `R` horizontal-link lines of length `C - 1` (`'-'` / `'.'`), then `R - 1` vertical-link lines of length `C` (`'|'` / `'.'`).
  - Exact Masyu rules: a single non-crossing closed orthogonal loop passing through every pearl; white pearls (`W`) must be traversed straight with a 90-degree turn in at least one of the two adjacent cells along the loop; black pearls (`B`) must turn 90 degrees and traverse straight through both immediately adjacent cells along the loop (legs of length `>= 2`). Every test puzzle has a unique valid solution.
  - Timing & Scoring: `2.2 s` per-test wall-clock cap (including Python startup). Among entries passing every hidden test case exactly, ranking is by trimmed-mean CPU time (`cpu_us`, 5 timed runs after 1 warmup, net of the do-nothing null-entry control).

---

## 2. Local Arena & Anti-Overfit Evaluation Suite (9,181 Puzzles)

All benchmarking and verification ran strictly locally, offline, and sequentially on 1 CPU core (`CPython 3.13.16`, `python -P -s -B`, `MAKEFUN_OFFLINE=1`, `UV_THREADPOOL_SIZE=1`, `OMP_NUM_THREADS=1`, `PYTHONDONTWRITEBYTECODE=1`), measuring subprocess CPU time via OS process times and wall time via `perf_counter_ns`, using 1 warmup + 5 timed runs (trimmed mean dropping min and max) net of a do-nothing null baseline.

| Dataset | Source / Seed | Blocks (`T`) | Puzzles | Shapes | Pearls | Role |
| --- | --- | --- | ---: | --- | --- | --- |
| `ex1-brief` | Official kit | 1 (`T=1`) | 1 | `4x4` | 4 | Brief canonical example |
| `ex2-edges` | Official kit | 4 (`T=1,2,16,32`) | 51 | All 16 (`4x4..7x7`) | 3–21 | Official edge & rule traps |
| `p1-practice` | Official kit | 166 (`T=1..32`) | 3,998 | All 16 (`4x4..7x7`) | 2–27 | Official practice benchmark #1 |
| `p2-practice` | Official kit | 163 (`T=1..32`) | 3,947 | All 16 (`4x4..7x7`) | 2–28 | Official practice benchmark #2 |
| `arena_generated` | `Random(20261226)` | 16 (`T=32`) | 512 | 32/shape (all 16) | 2–22 | Phase 2 local arena stress suite |
| `anti_overfit` | `Random(99182736)` | 40 (22 distinct `T` in `1..32`) | 672 | 42/shape (all 16) | 2–29 | Phase 3 fresh unseen generalization suite |
| **Total** | — | **390 blocks** | **9,181** | **All 16 shapes** | **2–29** | **100% independently verified** |

### Anti-Overfit Suite Design (`Random(99182736)`, 672 Fresh Puzzles)

Every puzzle in `anti_overfit` was independently verified with an exact cell-pattern counter (`count_solutions(..., limit=2) == 1`) and independent rule validator (`validate_masyu_solution == True`), with **zero D4 dihedral overlap** (across all 8 rotations/reflections) against all 8,509 official + arena puzzles:

- **Shape uniformity**: exactly 42 puzzles per `(R, C)` shape across all 16 shapes `4x4..7x7`.
- **Full pearl density spectrum (`2..29`)**: 11 minimal 2-pearl puzzles across multiple shapes and 12 maximal dense `7x7` meandering loops covering every density `24, 25, 26, 27, 28, 29` pearls (2 of each).
- **Stream framing stress**: 40 concatenated blocks spanning 22 distinct `T` values (`1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 17, 19, 20, 21, 23, 27, 29, 32`), explicitly including `T=1` (3 blocks), `T=32` (11 blocks), and varied intermediate sizes.
- **Adversarial & structural coverage**: 514 puzzles with adjacent `B`+`W` pearls; 538 puzzles with `W` having turns on both sides; 48 white-turn traps (`count_solutions(skip_white_turn=True) >= 2`); 48 black-leg traps (`count_solutions(skip_black_leg=True) >= 2`); 29 multi-loop decoy traps (`count_solutions(allow_multi_loop=True) >= 2`); 84 strictly transpose-asymmetric `6x6`/`7x7` grids plus 336 rectangular transpose-trap grids (`4x7/7x4`, `4x6/6x4`, `5x7/7x5`, `6x7/7x6`); and 11 minimal interior loops strictly inside `7x7` empty borders (all 4 outer rows/columns empty; minimum valid loop length is 8 cells, since a 4-cell `2x2` loop has 0 straight cells and therefore mathematically cannot host any valid `W` or `B` pearl).

---

## 3. Unblinded Multi-Route Single-Core Evaluation (`racer-1..4` <-> `C01..C04`)

Phase 2 evaluated the four candidate architectures under a blinded derangement (`C01..C04`), and Phase 3 independently re-ran the full 8,509-puzzle arena and 672-puzzle anti-overfit suite strictly blind before lifting the mapping:

| Blind ID | Source Route | Algorithm Family | Size (B / L) | 8,509 Arena Exact | 672 Anti-Overfit Exact | Phase 2 Builder Net CPU (`p1` / `p2` / `arena`) | Phase 3 Blind Re-Run Net CPU (`p1` / `p2` / `arena`) | Phase 3 Re-Run Gross Wall (`p1` / `p2`) | `b32` Med / P95 / Max (ms) | Worst Puzzle (ms) | Blind Rank |
| --- | --- | --- | --- | ---: | ---: | --- | --- | --- | --- | ---: | --- |
| **`C04`** | **`racer-3`** (`v1`) | Route 3: 7-Bit Cell-Tile Domain & Incremental Chain-Partner DFS | 25,547 / 754 | **8,509 / 8,509** | **672 / 672** | 390.62 / 416.67 / 46.88 ms | **390.62 / 427.08 / 46.88 ms** | 413.37 / 446.00 ms | 3.05 / 3.83 / 13.83 | 12.44 | **#1 (Pass)** |
| **`C02`** | **`racer-4`** | Route 4: DPLL/SAT 2-Implication & 3-Clause Edge Propagation | 23,183 / 733 | **8,509 / 8,509** | **672 / 672** | 453.12 / 473.96 / 67.71 ms | **442.71 / 468.75 / 67.71 ms** | 479.68 / 502.04 ms | 3.35 / 4.19 / 16.80 | 15.42 | **#2 (Pass)** |
| **`C01`** | **`racer-2`** | Route 2: Incremental `O(1)` Partner-Chain Link Backtracker | 31,581 / 962 | 7,857 / 8,509 | 640 / 672 | Fail (7,857/8,509) | Fail (7,857/8,509) | 601.99 / 613.36 ms* | N/A | N/A | **#3 (Fail)** |
| **`C03`** | **`racer-1`** | Route 1: Row-Pattern Bitmask + Frontier-Automaton DFS | 19,107 / 575 | 5,866 / 8,509 | 420 / 672 | Fail (5,866/8,509) | Fail (5,866/8,509) | 421.12 / 408.83 ms* | N/A | N/A | **#4 (Fail)** |

*\*Single correctness-pass wall time for failing candidates; all four candidates passed static checks (0 forbidden tokens, 0 `.so` substrings).*

### Reproducibility & Root-Cause Bug Audit

- **Builder vs. Blind Verifier Agreement**: The independent blind re-benchmark reproduced the exact candidate ranking (`C04 > C02 > C01 [fail] > C03 [fail]`), identical exactness counts on every file (`8,509/8,509`, `8,509/8,509`, `7,857/8,509`, `5,866/8,509`), and closely matching trimmed-mean timings (`C04` `p1` 390.62 vs. 390.62 ms, `p2` 416.67 vs. 427.08 ms; `C02` `p1` 453.12 vs. 442.71 ms, `p2` 473.96 vs. 468.75 ms).
- **`C01` (`racer-2`) Root Cause**: In `dfs()` (line 774), the black-pearl upward-leg legality check had an inverted comparison typo: `(eR[nu] == -1 or st[eR[nu]] == 1)` instead of `!= 1`. Whenever the cell `nu` directly above a black pearl had a right neighbor whose horizontal edge was not ON (which is required for a straight vertical upward leg), `u_ok` wrongly evaluated to `False`, pruning valid branches and causing 652 failures on the 8,509 suite (and 32/672 on `anti_overfit`).
- **`C03` (`racer-1`) Root Cause**: When transposing rectangular grids with `R < C` to `W = R, H = C`, `C03` solved the transposed instance accurately but emitted transposed vertical-edge rows (`dbytes`, containing `'|'`) directly as original horizontal-edge rows and transposed horizontal-edge rows (`hbytes`, containing `'-'`) directly as original vertical-edge rows without swapping `'|'` <-> `'-'` (lines 536–542). Consequently, `C03` passed 100% of `R >= C` grids (`320/320` in `arena_generated`, `420/420` in `anti_overfit`) and failed 100% of `R < C` grids (`0/192` in `arena_generated`, `0/252` in `anti_overfit`). In addition, eager table initialization across all widths `4..7`, a multi-pass `while changed:` fixpoint over 64 `up_dn_pairs` per row, and dict-based transition lookups kept its runtime near ~400 ms despite the superior row-pattern paradigm.

---

## 4. `v1 -> v2` Optimization Trajectory & Head-to-Head Verification

### Profiling `v1` & Designing `v2`

Profiling `v1` (`C04` / `racer-3`) on `p1-practice` showed 1,741,213 Python function calls (`propagate` consumed ~82% of runtime with 1.14M list `append` operations and 450K `len` calls), leaving `p1`/`p2` net CPU at ~380–427 ms (~403–446 ms gross wall). Because a 4x slower grader would push a 430 ms local run close to the 2.2 s wall limit, `v2` replaces the cell-by-cell propagator with a heavily engineered row-pattern frontier solver that combines the algorithmic paradigm of Route 1 with seven targeted CPython 3.13 optimizations:

1. **1-Limb Mersenne SWAR Bottom-Up Pruning**: Valid row patterns are grouped by top-edge interface `up_idx` (`0 .. 2^(W-1)-1`, where `max(cnt[u]) == 2^(W-1)` identically for every `W in {4,5,6,7}`) inside a uniform-stride integer with one zero guard bit per bucket (`stride = 10, 18, 35, 69` for `W = 4, 5, 6, 7`). A single C addition and mask `(c_r + lane_fill) & lane_carry` computes non-emptiness of all `n_up` buckets simultaneously, and a 1-limb Mersenne modulo (`% 511` or `% 131071` on 1, 1, 2, or 4 slices of 16 lanes) extracts packed 8/16-bit bucket masks in O(1) for zero-loop 8-bit chunk `dn` lookup — eliminating the 64-iteration `up_dn_pairs` loop and multi-pass fixpoint completely.
2. **Lazy Per-Width & Per-State Frontier Automaton**: `_build_solver(width)` constructs tables lazily on first encounter of each width using iterative 3-bit packed tile expansion and packed 3-bit integer state keys (`_build_state(s)` built lazily on first state visit), skipping transposed output tables altogether for `W = 7` (since `R < C <= 7` implies `W <= 6`).
3. **Verified `R < C` Transposition & Row-Mask Caching**: Rectangular grids with `R < C` are transposed so `W = min(R, C) <= 6` with verified inverse edge-character mapping (`d_tr` emits `'-'`/`'.'` for original H-rows; `h_tr` emits `'|'`/`'.'` for original V-rows). Repeated row byte strings (and transposed column tuples directly from `zip(*lines)`) hit `row_cache` / `row_cache_t` via zero-cost `try/except KeyError` indexing, returning pre-intersected row masks and forced vertical `B`-leg masks in O(1).
4. **Static Inter-Row Deductions & Inline Last-Row Closure**: Static `B`-border, adjacent `B-B`, and collinear `W-W-W` deductions narrow `row_cand` before the single bottom-up SWAR pass. In DFS, `r == 0` enters `r == 1` with `prev_ud = req_ud = forb_ud = 0` (since row 0 has `up_m == 0` and row 0's `B` pearls are already intersected into `row_cand[1]`), and `r == H - 2` checks row `H - 1` closure inline via `(c_last >> state_shift[ns]) & state_close_mask[ns]` (exact because row `H - 2` forbids downward `B` legs, row `H - 1` has `dn_m == 0`, and row `H - 1`'s upward `B` legs are already forced in `row_cand[H - 2]`).
5. **Local Bucket-Space DFS & Lazy Subset-Mask Dicts**: Inside DFS, shifting `row_cand[r] >> sh` reduces every candidate mask to `<= 64` bits, and `req_ud` / `forb_ud` / `bup_forb` constraints apply via single dict lookups (`d_on`, `d_off`, `d_boff`, cached lazily for multi-bit subsets).
6. **C-Pipeline Output Emission**: Non-transposed outputs emit via `out_extend(map(pat_h_nl.__getitem__, ...))`; transposed outputs emit via `b"\n".join(map(bytes, zip(*map(...))))`.
7. **Post-Grader Raw Binary FD I/O & Header Token Map (`_T_MAP`)**: Replaces `int(bytes)` parsing on concatenated block headers (`1 <= T <= 32`) with pre-encoded `_T_MAP` byte-token dictionary lookups (with `int(tok)` fallback) and replaces buffered Python `io` wrappers (`open(..., "rb")` / `open(..., "wb")`) with direct unbuffered `os.open` / `os.fstat` / `os.read` / `os.write` raw binary file-descriptor syscalls (`O_BINARY`-safe, with partial-read/write loop fallback).

### Artifact Metadata (`v1` vs. `v2`)

| Version | File | SHA-256 | Bytes | Lines | Imports | Forbidden / `.so` |
| --- | --- | --- | ---: | ---: | --- | --- |
| `v1` (`C04`) | `main.py` (snapshot) | `e82a642114f92933d747b3283e99c01f8c36b79fad80debee8b91796cc60b7df` | 25,547 | 754 | `os` (+ fallback `sys`) | `0` / `0` |
| `v2` (pre-I/O pass) | `main.py` (revision 1) | `6f1943264aa40d387cf0c1952cb3a47210b3048d77a102b3086fb158c71c8416` | 26,590 | 878 | `os` (+ fallback `sys`) | `0` / `0` |
| **`v2` (Final)** | **`main.py`** | **`357e5ae363a72c6daa0b043f9c4b4f488d099004335b9787650169ff45918d6d`** | **28,092** | **920** | **`os` (+ fallback `sys`)** | **`0` / `0`** |

### Head-to-Head Sequential Single-Core Benchmark (`v1` vs. `v2`)

| Benchmark | Puzzles | `v1` Net CPU (ms) | **`v2` Net CPU (ms)** | CPU Speedup | `v1` Net Wall (ms) | **`v2` Net Wall (ms)** | `v1` Gross Wall (ms) | **`v2` Gross Wall (ms)** | Exactness |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `p1-practice` | 3,998 | 380.21 | **93.75** | **4.06x** | 375.99 | **83.89** | 403.20 | **111.09** | **3,998 / 3,998** |
| `p2-practice` | 3,947 | 395.83 | **72.92** | **5.43x** | 404.12 | **86.15** | 428.33 | **110.37** | **3,947 / 3,947** |
| **Combined `p1+p2`** | **7,945** | **776.04** | **166.67** | **4.66x** | **780.11** | **170.04** | **831.53** | **221.46** | **7,945 / 7,945** |
| `arena_generated` | 512 | 46.88 | **26.04** | **1.80x** | 39.16 | **23.75** | 65.42 | **50.00** | **512 / 512** |
| `anti_overfit` | 672 | 46.88 | **26.04** | **1.80x** | 50.60 | **28.60** | 73.69 | **51.69** | **672 / 672** |

*Note: On Windows, `GetProcessTimes` quantizes subprocess CPU time in 15.625 ms ticks; trimmed-mean wall times (sub-microsecond resolution) confirm a consistent **4.48x–4.69x** net speedup on the ~4,000-puzzle practice files (`110–111 ms` gross wall vs. the `2,200 ms` limit — a **19.8x** wall-time safety margin, leaving >5x headroom even on a 4x slower grader).*

### Per-32-Batch & Worst-Case Latency (`v1` vs. `v2`)

| Suite | Metric | `v1` (ms) | **`v2` (ms)** | Improvement |
| --- | --- | ---: | ---: | ---: |
| 8,509-puzzle corpus (187 `T=32` batches) | `batch32` median | 3.03 | **0.46** | **6.53x** |
| 8,509-puzzle corpus (187 `T=32` batches) | `batch32` p95 | 3.78 | **0.60** | **6.29x** |
| 8,509-puzzle corpus (187 `T=32` batches) | `batch32` worst | 12.59 | **10.07*** | 1.25x |
| 8,509-puzzle corpus (8,509 puzzles) | Single-puzzle worst | 11.76 | **0.59*** | **19.84x** |
| 672-puzzle `anti_overfit` (11 `T=32` batches) | `batch32` median | 1.90 | **0.28** | **6.83x** |
| 672-puzzle `anti_overfit` (11 `T=32` batches) | `batch32` p95 | 3.20 | **0.47** | **6.78x** |
| 672-puzzle `anti_overfit` (11 `T=32` batches) | `batch32` worst | 3.53 | **0.58** | **6.12x** |
| 672-puzzle `anti_overfit` (672 puzzles) | Single-puzzle worst | 3.30 | **0.25** | **13.05x** |

*\*For `v2` on the 8,509 corpus, both `batch32` worst (`10.07 ms` on `ex2-edges` batch 1) and single-puzzle worst (`0.59 ms` on `ex2-edges` puzzle #0) reflect one-time cold lazy initialization of width tables `W=6,7` and `W=5`, respectively, since the timing helper only pre-warms on the `4x4` `ex1-brief` file; all warm `T=32` batches finish in `< 0.9 ms`.*

---

## 5. Final Compliance, Determinism & Official `grade-local` Verification

- **Exactness**: **9,181 / 9,181 (100.0%)** exact byte-for-byte match and independent Masyu validator pass across `ex1-brief` (1), `ex2-edges` (51), `p1-practice` (3,998), `p2-practice` (3,947), `arena_generated` (512), and `anti_overfit` (672).
- **Dual-Run Byte-for-Byte Determinism**: Verified across 2 independent runs on all 6 files (`ex1-brief`: `19a91894...`, `ex2-edges`: `e0eaa790...`, `p1-practice`: `36711819...`, `p2-practice`: `1ba74474...`, `arena_generated`: `f01e9c8e...`, `anti_overfit`: `edcc6ce2...`), plus verified `stdin` fallback on `ex1-brief` and `ex2-edges`.
- **Official `grade-local` (`v2` Final)**:
  - `status = finished`, `valid = true`, `passed = true`, **`score = 100`**, **`tests_passed = 4/4`** (`ex1-brief`, `ex2-edges`, `p1-practice`, `p2-practice`), **`l1.reproduced = true`**.
  - `snapshot_sha256 = d2ada19f19e88efc7aebcd25668ecc2b301f896d0b824ba16a282aaafa136a88`
  - `result_sha256 = 5733ba09e403f6dbe71822e4a04c82a0741a5b2176a62dd74c9b743953868131`
- **Static Gate & Repository Hygiene**:
  - `main.py` imports only `os` at top level (and `sys` inside the `stdin` fallback branch); `0` forbidden tokens (`ctypes`, `_ctypes`, `cffi`, `ExtensionFileLoader`, `create_dynamic`); `0` `.so` substrings; total deliverable source footprint (`LICENSE` + `main.py` + `REPORT.md`) is well under `1 MiB` (~40 KiB).
  - All deliverables (`LICENSE`, `main.py`, `REPORT.md`) passed automated desensitization checks (zero local OS paths, usernames, handles, or private directory names) and repository cleanliness checks.
