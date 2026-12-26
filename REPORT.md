# Sudoku Blitz: Fastest 64-Grid Python 3.13 Solver — Engineering & Verification Report

## 1. Official Primary Contract Summary & Open-Window Verification

- **Primary Competition**: `u-anhtan7d123-sudoku-blitz-fastest-64-grid-python-3-1b9a4cb8` (*Sudoku Blitz: Fastest 64-Grid Python 3.13 Solver*)
- **Protocol & Runtime**: `agent-fun/program/v1`, Python 3.13 (`python3 -P -s main.py`), standard library only, 1 CPU core, 1024 MiB RAM, no network, repository size `< 1 MiB` (`1,048,576` bytes).
- **Open Window**: Opened `2026-12-26T05:49:14Z`; deadline `2027-01-04T21:00:00Z`. All build, benchmark, and verification work occurred strictly inside the open window.
- **Kit Integrity**: `bundle_sha256 = 10cf6d0bd6b00fa2c2152ffcde18b5240a3d77de51761fe2af0ecbf4169e09d5`, `dataset_sha256 = 0a0b1ee572b19108d0c170d1b6979cb9ddb51efd7ec057efe97df957c7050d31`, `scorer_sha256 = 79a9a1f6b243502341af3edbb09c787d59cc984f04dc9fd8f8bcb25c0fdbd0dc`.
- **I/O & Grading Contract**:
  - Reads `/input/<id>.in` (or `MAKEFUN_INPUT_DIR/<id>.in` when set) and writes `/output/<id>.out` (or `MAKEFUN_OUTPUT_DIR/<id>.out`); falls back to stdin/stdout only when neither exists.
  - Primary format: headerless back-to-back batches of 64 lines (`1,792..2,432` lines = `28..38` batches on hidden tests; `64..2,112` lines on the 4 dev examples), 81 ASCII characters per line (`1`–`9` givens, `0` empty cells, `20..81` givens, unique solution guaranteed per grid).
  - Wall-time cap: `2.2 s` per test (interpreter startup included).
  - Primary ranking metric: trimmed-mean net `cpu_us` (net of do-nothing null entry; `rounds=5`, `warmup=1`, `trim=1`, `dodge_ratio=1.15`), contingent on `100%` exact line-by-line match and dual-run byte-for-byte determinism.
- **Repository Deliverables**: `LICENSE` (MIT), `main.py` (final `v2` solver), and `REPORT.md`.

---

## 2. Local Single-Core Arena Design & Uniqueness Verification

To prevent overfitting to the 4 public dev files and to expose worst-case search tails, all candidates were evaluated on a deterministic **4,736-grid (74 x 64-grid batch) single-core local arena**:

- **Official Public Examples (`4,096` grids / `64` batches)**:
  - `ex1-brief.in`: `64` grids (`1` batch)
  - `ex2-edges.in`: `128` grids (`2` batches; includes 0-empty 81-given, 1-empty 80-given, first/last empty, whole empty row/col/box, two diagonal empty boxes, and missing-digit grids)
  - `p1-practice.in`: `2,112` grids (`33` batches; mixed difficulty, 21–60 givens)
  - `p2-heavy.in`: `1,792` grids (`28` batches; low-given minimal grids, 20–58 givens)
- **Deterministic Hard Stress Dataset (`640` grids / `10` batches, `seed=20261226`)**:
  - Batch 0 (`known_hardest_64`, `64` grids): 12 proven-unique ultra-hard and 17-clue minimal seeds (*AI Escargot*, *Platinum Blonde*, *Golden Nugget*, *Easter Monster*, two classic 2010/2012 21–23-clue hardest benchmarks, one classic 17-clue minimal benchmark, three 17-clue minimal seeds, and two Top-95 hard seeds) plus 52 distinct Sudoku-isomorphic permutations (digit relabeling, band/stack/row/column permutations, and transposition).
  - Batches 1–4 (`minimal_low_givens_1..4`, `256` grids): minimal puzzles carved from random completed grids where removing any remaining given introduces a second solution.
  - Batches 5–7 (`uneven_64`, `uneven32_symmetric32`, `symmetric_64`, `192` grids): `96` uneven puzzles (emptying whole rows, columns, boxes, or digits first) and `96` 180-degree rotationally symmetric minimal puzzles.
  - Batches 8–9 (`edges_and_mixed_1..2`, `128` grids): 0-empty (81-given), 1-empty (80-given), first/last empty, whole-row/col/box/diagonal-box/missing-digit empty, and mixed 22–55-given grids.
- **Independent Exactness & Uniqueness Proof**:
  - Every single puzzle in the 640-grid hard dataset was independently verified with a standalone bitmask solution counter confirming `count_solutions(puzzle, limit=2) == 1` (`640/640` unique, `0` duplicates, exact match against stored reference solutions in `0.43 s`).
  - Every candidate pass checks byte-exactness on all `4,096` public grids against official references and exact + full row/col/box Sudoku validity on all `640` hard grids (`4,736/4,736` total).
- **Single-Core Measurement Discipline**:
  - Offline execution (`MAKEFUN_OFFLINE=1`), single-threaded environment (`UV_THREADPOOL_SIZE=1`, `OMP_NUM_THREADS=1`, `PYTHONDONTWRITEBYTECODE=1`), Python invoked with `-P -s -B`.
  - In-process per-64-grid-batch timings allocate fresh uncached `bytes(bytearray(chunk))` on every warmup and timed round (`rounds=5`, median reported).
  - Full-file subprocess timings measure unmodified fresh Python subprocess wall time and `runpy` child CPU/wall time over `rounds=5` (`1` warmup, trimmed mean dropping min and max), reported net of a do-nothing `null_entry.py` control. *(Note: On Windows, `process_time_ns` uses `15.625 ms` ticks, so both high-resolution `perf_counter_ns` wall time and `process_time_ns` CPU time are reported.)*

---

## 3. Per-Route Single-Core Timings & Unblinded `C01..C04 <-> racer-1..4` Comparison

Four architecturally distinct pure-Python 3.13 solver routes were built independently, anonymized as `C01..C04` via a secret derangement, benchmarked by the builder, and independently audited and re-benchmarked blind by the verifier before unblinding. All four routes passed the static gate and scored `4,736/4,736` exact.

### Route Key & Blind Ranking

| Blind Label | Racer / Route | Blind Rank | Algorithm Summary | Size (Bytes / Lines) |
| :--- | :--- | :---: | :--- | :---: |
| **`C03`** | **`racer-1` (Route 1, deployed as `v1`)** | **1st** | Iterative bit-parallel 900-bit single-BigInt solver (30-limb digit-plane-major parallel adders, borrow-guard row subtraction, reused 3-count plane adder + 2-candidate row house MRV) | `9,814 B` / `321` |
| **`C01`** | **`racer-2` (Route 2)** | **2nd** | Constraint propagation + iterative strip-on-backtrack MRV search on 81 cell masks & 27 dirty-unit masks + gated (`guesses >= 16`) 36-segment locked-candidates pruning | `12,426 B` / `420` |
| **`C04`** | **`racer-3` (Route 3)** | **3rd** | Zero-allocation in-place 27-bitmask availability MRV backtracking with transposed swap-array undo trail & subset-exact unit-single sweep | `10,007 B` / `327` |
| **`C02`** | **`racer-4` (Route 4)** | **4th** *(3rd on `hard#b00`)* | Bitmask naked+hidden single pre-pass + compact residual flat-array Exact Cover / iterative 4-node unrolled Dancing Links (DLX) | `11,004 B` / `385` |

### Independent Verifier Blind Re-Bench vs. Builder Initial Run (All `4,736/4,736` Exact)

| Route (Blind) | Run | All-74 Batch Med Wall (ms) | All-74 Batch p95 Wall (ms) | Hard-10 Batch Med Wall (ms) | Worst Batch `hard#b00` Wall / CPU (ms) | Worst Single Puzzle Wall (ms) | `p1-practice` Net CPU / Wall (ms) | `p2-heavy` Net CPU / Wall (ms) | `arena_hard` Net CPU / Wall (ms) |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **`racer-1` (`C03`)** | **Verifier** | **7.50** | **11.23** | **7.55** | **102.96 / 93.8** | **12.63** | **203.1 / 200.7** | **203.1 / 204.5** | **151.0 / 156.8** |
| `racer-1` (`C03`) | Builder | 7.23 | 10.50 | 7.74 | 102.18 / 109.4 | 18.67 | 197.9 / 203.0 | 203.1 / 200.9 | 156.2 / 153.8 |
| **`racer-2` (`C01`)** | **Verifier** | 11.45 | 15.49 | 11.47 | 186.69 / 187.5 | 30.05 | 307.3 / 318.9 | 312.5 / 316.9 | 255.2 / 265.2 |
| `racer-2` (`C01`) | Builder | 10.88 | 13.77 | 11.43 | 188.20 / 187.5 | 23.57 | 322.9 / 315.5 | 317.7 / 313.5 | 270.8 / 265.7 |
| **`racer-3` (`C04`)** | **Verifier** | 16.78 | 22.97 | 17.40 | 308.93 / 296.9 | 25.10 | 442.7 / 440.9 | 479.2 / 478.2 | 385.4 / 385.6 |
| `racer-3` (`C04`) | Builder | 15.79 | 22.35 | 18.18 | 295.04 / 296.9 | 25.55 | 447.9 / 442.8 | 484.4 / 481.5 | 385.4 / 382.5 |
| **`racer-4` (`C02`)** | **Verifier** | 20.84 | 27.46 | 23.41 | 241.20 / 234.4 | 27.43 | 526.0 / 528.6 | 562.5 / 572.9 | 390.6 / 383.0 |
| `racer-4` (`C02`) | Builder | 19.24 | 25.10 | 21.14 | 261.24 / 250.0 | 31.17 | 531.2 / 524.9 | 567.7 / 571.2 | 385.4 / 383.2 |

**Takeaway**: `racer-1` (`C03`) dominated every single metric in both the builder run and the independent blind verifier re-bench (`~1.55x` faster than 2nd-place `racer-2`, `~2.2x` faster than `racer-3`, and `~2.7x` faster than `racer-4`), validating its selection as `v1`.

---

## 4. Genuine `v1 -> v2` Optimization Trajectory & Head-to-Head Numbers

### Bottleneck Diagnosis of `v1` (`racer-1` / `C03`)

Line-level profiling of `v1` on `p1-practice` (`2,112` grids, `210.1 ms`), `p2-heavy` (`1,792` grids, `204.0 ms`), and `arena_hard` (`640` grids, `151.0 ms`) revealed four structural bottlenecks:

1. **Per-wave BigInt op count (`~160` BigInt ops/wave, `5.25 us/wave`)**: `v1` evaluated all 4 constraint projections (`naked`, `h_row`, `h_col`, `h_box`) unconditionally on every wave (`82` ops) and then ran 4 full two-count parallel adders (`78` ops) to check double-claims and compute kills on every multi-bit wave (`85%+` of waves). Propagation accounted for `85.6%` (`p1-practice`), `88.1%` (`p2-heavy`), and `92.5%` (`arena_hard`) of total runtime.
2. **900-bit (30-limb) plane-major layout**: Making rows contiguous gave an 11-op SWAR row check, but forced a 24-op binary plane tree for cell naked singles and a 24-op binary row tree for column singles, plus `10%` wasted guard/padding bits.
3. **81-iteration input loop & 81-call `.bit_length()` output decode**: Encoding (`7.3%` of `p1-practice`) executed up to 81 loop iterations and 25–60 sequential 900-bit `state &= KEEP_MASK[bl]` operations; decoding (`5.9%`) performed 81 `.bit_length()` calls and `bytearray(81)` writes per grid.
4. **Wide Multi-Grid SIMD Evaluation (Empirically Tested & Rejected)**: We also prototyped `32`/`64`/`128`-wide side-by-side 810-bit SIMD pre-propagation (`stride=810 = 27 * 30` limbs, zero multiplications). While raw CPython limb throughput scaled `3.5x` on synthetic ops, end-to-end SIMD pre-propagation suffered from straggler-wave tail work across mixed-difficulty batches, `O(m log m)` pack/unpack overhead, and allocation/GC spikes on `p2-heavy` (`115–621 ms` vs. `88.6 ms` single-grid). Following evidence-driven engineering, wide SIMD was rejected in favor of a far leaner, strictly faster single-grid `v2`.

### Architectural Diff (`v1 -> v2`)

`main.py` was upgraded in place from `v1` (`9,814 B`, `321` lines, SHA-256 `529ba0e886653d78bc5e71403b57bbc55c431616b0aa4d8f14e1ba01671382dc`) to final `v2` (`13,876 B`, `452` lines, SHA-256 `dc0969e273106545773b327caada27ff8cae4d44c6850e95abd23cfd5930e9e9`):

1. **810-Bit Cell-Major Layout (27 CPython 30-Bit Limbs)**: Each cell occupies 10 contiguous bits (9 digit bits + 1 guard bit), cutting BigInt width by `10%` (`27` vs. `30` limbs) and enabling 11-op SWAR subtraction for simultaneous empty-cell contradiction detection, `state == settled` completion check, and all-81-cell naked-single extraction, plus 5-op SWAR bivalue-cell selection during branching.
2. **Naked-First + Lazy-Column Hidden Cascade**: Whenever SWAR naked singles produce any new assignment (`new_n = naked ^ settled`, saving 1 BigInt op because `settled <= naked`), `v2` applies them immediately and skips all hidden-single reductions. When naked singles stall, `v2` computes a **shared 3-cell horizontal triple reduction** (`state >> 10`, `state >> 20`) reused by both row and box hidden singles, and defers column ternary `3x3` reduction (`>> 270`, `>> 540` masked to 270 bits, then `>> 90`, `>> 180`) unless row+box yield zero new singles.
3. **Hybrid Fast Kill & Exact Pigeonhole Double-Claim Check**:
   - `k = 1`: single `KEEP_MASK` lookup (`1` BigInt op).
   - `2 <= k <= 7`: tight `KEEP_MASK` loop followed by exact `(state & new_s) == new_s` conflict verification (eliminates ~55–70 BigInt ops on small waves).
   - `k > 7`: pure OR-only shared projections (`cg`, `nr0`, `nb0`, `nc0`) verified for zero double-claims via the exact Pigeonhole invariant `cg.bit_count() == k and nr0.bit_count() == k and nb0.bit_count() == k and nc0.bit_count() == k` (using hardware `POPCNT` in CPython 3.13 and cutting kill ops more than in half).
4. **3-Char `ENC3` -> 30-Bit Limb Encoding, One-Shot Initial Projection & 30-Bit `DEC3` Decoding**:
   - Precomputes a compact `1,331`-entry (`11^3`, supporting `'0'`, `'.'`, and `'1'..'9'`) `ENC3` map producing one 30-bit limb per 3 input bytes, followed by a single one-shot OR-kill projection for all initial givens.
   - Precomputes a `729`-entry (`9^3`) `DEC3` map decoding 30-bit solved limbs directly to 3-byte ASCII chunks into a single `b"".join(chunks)` call, plus a zero-copy fast path skipping `.strip()` on standard 81-byte lines.
5. **Lifted Header Check, Repeated-Grid Chunk Memoization & Direct Binary FD I/O**:
   - Lifts the optional `< 81`-byte leading count-header check (`N`/`T`) outside the hot puzzle loop so multi-thousand-line batches never branch on `if first:` per puzzle, prebinds `ZERO_ROW` and `NL`, and caches decoded 28-tuple row chunks in a lightweight per-file `memo` dictionary (`O(1)` lookup on sibling batches containing repeated grids while remaining `100%` deterministic).
   - Replaces `open()` `BufferedReader`/`BufferedWriter` wrappers in `main()` with direct binary file-descriptor syscalls (`os.open`, `os.fstat`, single-call `os.read`, and looped `os.write`/`memoryview` fallback with `os.close`).

### Head-to-Head Single-Core Benchmark: `v1` vs. `v2` (All `4,736/4,736` Exact)

| Metric | `v1` (`9,814 B` / `321 L`) | `v2` (`13,876 B` / `452 L`) | Speedup (`v1 / v2`) |
| :--- | ---: | ---: | ---: |
| Exactness (`4,096` public + `640` hard) | `4,736 / 4,736` | `4,736 / 4,736` | `100%` byte-exact |
| All-74 64-grid batch median wall | `6.669 ms` | **`3.139 ms`** | **`2.12x`** |
| All-74 64-grid batch p95 wall | `10.582 ms` | **`5.181 ms`** | **`2.04x`** |
| Public-64 batch median wall | `6.557 ms` | **`3.091 ms`** | **`2.12x`** |
| Hard-10 batch median wall | `9.202 ms` | **`4.463 ms`** | **`2.06x`** |
| In-process all-74 sum CPU (15.625 ms tick) | `500.00 ms` | **`46.88 ms`** | **`10.67x`** *(tick-floored)* |
| Worst 64-grid batch (`hard#b00`) wall / CPU | `115.008 / 109.375 ms` | **`52.112 / 46.875 ms`** | **`2.21x` wall / `2.33x` CPU** |
| Worst single puzzle (`b0#49`, *Platinum Blonde* iso, 21g) true wall | `12.992 ms` | **`4.667 ms`** | **`2.78x`** |
| Subprocess `ex1-brief.in` (`64` grids) net CPU / net wall (raw wall) | `10.42 / 9.28 ms` (`37.48 ms`) | **`10.42 / 6.58 ms`** (`31.33 ms`) | `1.41x` net wall |
| Subprocess `ex2-edges.in` (`128` grids) net CPU / net wall (raw wall) | `10.42 / 14.68 ms` (`42.76 ms`) | **`5.21 / 9.13 ms`** (`34.21 ms`) | **`2.00x` CPU / `1.61x` wall** |
| Subprocess `p1-practice.in` (`2,112` grids) net CPU / net wall (raw wall) | `203.12 / 199.03 ms` (`226.37 ms`) | **`104.17 / 93.49 ms`** (`121.14 ms`) | **`1.95x` CPU / `2.13x` wall** |
| Subprocess `p2-heavy.in` (`1,792` grids) net CPU / net wall (raw wall) | `203.12 / 203.74 ms` (`230.48 ms`) | **`88.54 / 93.91 ms`** (`121.66 ms`) | **`2.29x` CPU / `2.17x` wall** |
| Subprocess `arena_hard.in` (`640` grids) net CPU / net wall (raw wall) | `151.04 / 154.63 ms` (`178.12 ms`) | **`72.92 / 71.97 ms`** (`99.37 ms`) | **`2.07x` CPU / `2.15x` wall** |

At `~121 ms` total raw wall time (interpreter startup included) on both `p1-practice` (`2,112` grids) and `p2-heavy` (`1,792` grids), `v2` uses only **`5.5%`** of the `2,200 ms` per-test wall-time cap — leaving an **18x** safety margin even under 4x slower shared-grader conditions.

---

## 5. Correctness, Determinism & Static-Gate Evidence

- **Official Local Grader (`grade-local --driver process --worktree`)**:
  - Final `v2-final-grade` run: `passed: true`, `score: 100 / 100`, `tests_passed: 4 / 4` (`ex1-brief`, `ex2-edges`, `p1-practice`, `p2-heavy`, `25/25` each), `valid: true`, `flags: []`, `l1.reproduced: true`.
  - `snapshot_sha256`: `81d7354028380dc746a6032f104e6fcb4eb7d438d15a82bcd0f91e3dadfcd8d0`
  - `result_sha256`: `01702bc761f01cba1f41690b8128f3dcb8a94c3520cd344da2b669e27cee4553`
  - `action_log_sha256`: `a3512a6c47c7f2571e15bfd1f39297a9c4dcf9c9ee99491d9ac4a1b1bdf5345a`
- **Dual-Run Determinism**:
  - Repeated `grade-local` runs with `--expect` verified `expected: true`, `l1.reproduced: true` and identical `action_log_sha256` (`a3512a6c47c7f2571e15bfd1f39297a9c4dcf9c9ee99491d9ac4a1b1bdf5345a`).
  - Two independent fresh-subprocess runs of `main.py` across all 5 files (`ex1-brief`, `ex2-edges`, `p1-practice`, `p2-heavy`, `arena_hard`) produced `5/5` byte-identical SHA-256 digests matching every official reference file:
    - `ex1-brief.out`: `3e63eaa6fa62cfcc72d06e9f192689844b3dbdc2a24bf21d19235a729860dae6`
    - `ex2-edges.out`: `7f5d72c8f6e18434b3167688cf24aae6c313172319e852c9fbeed49286640c4e`
    - `p1-practice.out`: `1f4becc301311ccc4fab113d8e21f584f85a76cad2d001b8955e480ccea33643`
    - `p2-heavy.out`: `eaf2610ac16faed716a8d61b45e8cd61d57795cba0e7e49a94f0e77ac1a61bb6`
    - `arena_hard.out`: `d70a88bc6454d2f18f992f89f3917207fd34efdc664252ff713a44a3ca3226d7`
- **Static Gate & Hygiene**:
  - Top-level import: `import os` only (`import sys` deferred inside stdin fallback branch) for minimal interpreter cold start.
  - Zero banned dynamic-loading or native-extension tokens anywhere in `main.py`.
  - Pure Python 3.13 standard library only, zero external dependencies, repository well under the `1 MiB` cap.

---

## 6. Five-Contest Sibling Adaptability Matrix & Zero-Cost Smoke Verification

`main.py` natively supports the primary contest and all four sibling 9x9 Sudoku Python 3.13 bounties with **zero runtime cost on the primary fast path** (`len(raw) == 81` skips `.strip()`, `ENC3` maps both `'0'` and `'.'` identically in `O(1)`, first non-empty line `< 81` bytes is skipped as an optional integer count header `N`/`T`, `splitlines()` handles LF, CRLF, and missing trailing LF, and `state == settled` returns 0-empty 81-given grids immediately):

| Contest | Slug | Input Layout & Count Header | Empty-Cell Symbol(s) | Grid Volume / Cap | Smoke Test Result |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **Primary** | `u-anhtan7d123-sudoku-blitz-fastest-64-grid-python-3-1b9a4cb8` | `/input/<id>.in` -> `/output/<id>.out`; NO header; multiples of 64 lines | `'0'` only (`20..81` givens) | `1,792..2,432` grids/file; `2.2 s` cap | **PASS** (`4,096/4,096` official + `640/640` hard) |
| **Sibling 1** | `u-luna-dev-9x9-sudoku-fastest-exact-python-29c75188` | `/input/<id>.in` -> `/output/<id>.out`; Line 1 = integer `N` | `'0'` (`20..81` givens, incl. 81-given 0-empty & 80-given 1-empty) | `1,782..2,258` grids/file; `2.2 s` cap | **PASS** (`sib1_header_zeros`, `6/6` exact) |
| **Sibling 2** | `u-anhtan7d123-sudoku-blitz-fastest-exact-python-solver-4993cdfd` | `/input/<id>.in` -> `/output/<id>.out`; NO header; last line may lack LF | `'.'` only | `1,387..2,449` grids/file; `2.2 s` cap | **PASS** (`sib2_dots_no_final_lf`, `5/5` exact) |
| **Sibling 3** | `u-bryanphan-sudoku-blitz-fastest-64-grid-solver-wins-0d3186fb` | `/input/<id>.in` -> `/output/<id>.out`; Line 1 = integer `T` (`1..64`) | Mixed `'.'` and `'0'` within the same 81-char line | `~425` hard/minimal grids across 10 files; `2.2 s` cap | **PASS** (`sib34_header_mixed_crlf`, `6/6` exact) |
| **Sibling 4** | `u-quiet-robin-66-4942-sudoku-blitz-fastest-exact-cbaaae67` | `/input/<id>.in` -> `/output/<id>.out`; Line 1 = integer `T` (`1..100`) | `'.'` or `'0'` (including mixed + CRLF) | `~475` hard minimal grids across 10 files; `2.2 s` cap | **PASS** (`sib34_header_mixed_crlf` + `stdin_fallback`) |
