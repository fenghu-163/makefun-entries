# Word Ladder Blitz — Final Engineering, Verification & Optimization Report

## 1. Official Contest Contract Summary & Open-Window Verification

- **Competition**: Word Ladder Blitz: Fastest Shortest Chain Solver (`u-bryanphan-word-ladder-blitz-fastest-shortest-chain-4c9b19c9`)
- **Schedule & Open-Window Status**:
  - `opens_at`: `2026-12-26T00:31:31Z` (open at evaluation time)
  - `deadline`: `2027-01-04T18:00:00Z`
- **Official Kit & Bundle Integrity**:
  - `bundle_sha256`: `466c1af5986cab87d5d381fd9c9c5a6c951376dd315e1eb1fc163002e98232c1` (`19/19` kit files verified intact)
  - Dev pack `input_sha256`: `bc93fac320d9a518c1e26936fc014deab0ee94a351c74e343b1e291b2c46f81a`
  - Dev pack `reference_sha256`: `56f2bc8d0873c13171e9848b6d99236cd2eef853891f01d03b406bcf5dcb7dad`
  - Dev pack `dataset_sha256`: `2a9d5fc8b356758829780b93044a9ab24f934f66314426112a1634c3e921292d`
  - Final pack `input_sha256`: `83750535184761f212bd3f59f21eb9619e2cb11e277a608966fa0f1fbdb33f5c`
  - Final pack `reference_sha256`: `56aca3a3ff034ae9bd6cd941c11530886d0d7de0037235f55517d54ef272e9f6`
  - Sealed `oracle_sha256`: `7f1f9386d6719c6fbf4098910a71bc1d0e12b6d64d9bc3b147b21436e0327963`
- **Runtime & Sandbox Constraints**:
  - Harness: `program/v1`, `python3.13` invoked as `python3 -P -s main.py`, Python standard library only, source-text only (`source_only: true`), repository size cap `1,048,576` bytes (`1 MiB`).
  - Execution sandbox: `1` CPU core, `1024 MB` RAM, at most `64` processes, zero network access, `2.2 s` per-test wall-clock cap (including Python interpreter startup), and mandatory 2-run byte-for-byte identical output determinism.
  - Static compliance: zero binaries, zero minified/generated/lock files, and zero dynamic native-module or shared-library loaders anywhere in repository source text.
- **I/O Layout & Problem Specification**:
  - Each run reads `/input/<id>.in` and writes deterministic UTF-8 plain decimal integers (one per line, no blank lines, no leading signs/spaces/zeros, optional trailing LF) to `/output/<id>.out`.
  - Each `.in` file concatenates multiple independent inputs back-to-back to EOF (14–19 inputs per hidden file, 426–451 total cases per hidden file). Each input begins with `T` (`1 <= T <= 32`), followed by `T` cases of `START END N` (`1 <= N <= 500`, uniform lowercase ASCII `a–z` word length `1 <= L <= 10`) and `N` distinct dictionary words.
  - Exact shortest-chain edge rules:
    - `START == END` yields `0` regardless of whether `START` appears in the dictionary.
    - `END` absent from the dictionary yields `-1`, even when Hamming distance between `START` and `END` is `1`.
    - `START` need not appear in the dictionary; every word after `START` (including `END`) must appear in the case's dictionary.
    - Maximum finite shortest path length is `500` (`N = 500`, `START` outside dictionary); unreachable pairs yield `-1`.
- **Scoring & Official Reference Baseline**:
  - Gate: `100%` exactness across every hidden case.
  - Metric: `cpu_us` — trimmed mean of `5` timed single-core runs after `1` untimed warmup (`trim = 1`, middle `3` of `5`), net of the do-nothing null-entry control timed alongside entries, with `95%` one-sided confidence separation (`dodge_ratio = 1.15`).
  - Published house reference net CPU baseline (on the reference single-core host): `74 ms` on `p1-practice.in`, `59 ms` on `p2-gates.in`, and `60–76 ms` per hidden test file (`682 ms` total across 10 hidden files).

---

## 2. Local Arena & Independent Anti-Overfit Stress Suite Design

All evaluation ran strictly locally, offline, and sequentially on a single CPU core (`python -P -s -B`, `UV_THREADPOOL_SIZE=1`, `OMP_NUM_THREADS=1`, `PYTHONDONTWRITEBYTECODE=1`), on CPython `3.13.16`.

| Suite / File | Batches (`T`) | Cases | Words | Purpose & Distribution | Ground-Truth Oracle |
| --- | ---: | ---: | ---: | --- | --- |
| `ex1-brief.in` | 1 | 2 | 9 | Brief example (`L=3`, `N=3..6`, absent `END`) | Official reference |
| `ex2-edges.in` | 4 | 19 | 2,568 | 19 hand-made edge cases (`L=1..10`, `N=1..500`, 500-step chains, detours) | Official reference |
| `p1-practice.in` | 15 | 433 | 188,609 | Hidden-like mixed distribution (`L=3..10`, `N=6..500`) | Official reference |
| `p2-gates.in` | 14 | 341 | 170,500 | Hard parted/bottleneck distribution (`N=500`, `L=3..10`, no trivial `0`/`END`-absent) | Official reference |
| `arena_synth.in` (seed `20261226`) | 16 | 512 | ~210,000 | Synthetic thrown/spoken/grown/sown, parted 0/1-bridge, 500/499/broken serpents, `L=10` reversals, Hamming-2 `4–8`-step detours, dense disconnected cliques, `L=1..10` boundaries | Arena BFS oracle + cross-checked `512/512` (`0` mismatches) by independent verifier BFS oracle |
| **Arena Subtotal** | **50** (`45` timed) | **1,307** | **~571,686** | Primary blind ranking & head-to-head timing benchmark (`p1+p2+synth` = 45 batches) | Official refs + dual BFS oracles |
| `anti_overfit.in` (fresh seeds `20270104`, `31415926`) | 20 (`T in {1,5,17,31,32}`) | **506** | **126,987** | Independent anti-overfit stress: fresh `N in {1,2,3,19,47,48,127,499,500}`, all `L=1..10`, shuffled dicts, `k=1` single-varying-column traps (`START` in/out, `const_diff=0/1/2`), 500/499/broken serpents, 1-bridge & 0-bridge parted graphs, dense disconnected cliques, Hamming-2 `4–8`-step detours (`zero=8, one=32, neg1=267, ge499=4, mid=195`) + 5 I/O variants (`lf`, `no_trailing_lf`, `crlf`, `crlf_no_trailing`, `empty`) | Independent textbook unidirectional BFS oracle (`anti_overfit.py`) |
| **Combined Total** | **70** | **1,813** | **~698,673** | End-to-end correctness & generalization gate | **100.0% (`1,813 / 1,813`) verified** |

### Arena Fairness & Timer Audit
- `arena.py` executes every candidate via fresh `python -P -s -B` subprocesses with the output directory deleted before every warmup and timed round (zero caching), measures `1` untimed warmup + `5` timed rounds using Windows `GetProcessTimes` (`kernel + user`), computes trimmed mean of the middle `3` samples, and subtracts the `null_entry.py` do-nothing baseline (`pass`) timed identically.
- Every candidate is checked for `rc == 0`, empty `stdout`/`stderr`, zero blank lines, zero forbidden substrings, and `100%` exact line-by-line output equality.
- **Measurement-granularity note**: Windows process CPU accounting ticks at `15.625 ms` (`64 Hz`), so single fast 32-case batches completing in `3.7–5.0 ms` wall time quantize to `0.0 ms` CPU individually; 45-batch cumulative CPU totals, high-resolution wall-clock percentiles, and full-file subprocess CPU/wall sums provide the clean, repeatable timing signal.

---

## 3. Unblinded Per-Route Single-Core Timings & Correctness (`C01..C04 <-> racer-1..4`)

All four routes were evaluated under strict author/route blindness (`C01..C04`) before unblinding. Every route achieved **100.0% exactness** (`1,307/1,307` on Arena + `506/506` on Anti-Overfit + all `5/5` formatting/EOF variants + dual-run determinism) with `import os`-only cold startup and zero forbidden substrings.

### Blind-to-Unblinded Route Mapping & Architectural Summary

| Rank | Blind ID | Racer & Route | Core Algorithm | Code Size | Arena Exact | Anti-Overfit Exact |
| ---: | --- | --- | --- | ---: | ---: | ---: |
| **1st** | **`C03`** | **`racer-1` (Route 1)** | Bidirectional Bitset BFS with Positional Letter Bitmasks (`bytes.translate` + base-2 `int`) & Unrolled 2-Register 1-Miss Word Filter (**selected as `v1`**, upgraded to `v2`) | 10,347 B (309 L) | 1,307 / 1,307 | 506 / 506 |
| **2nd** | **`C01`** | **`racer-2` (Route 2)** | Bidirectional BFS with Consume-Once Positional Slice Cliques (`int.from_bytes` Byte-Masked Keys & Singleton Promotion) | 5,090 B (164 L) | 1,307 / 1,307 | 506 / 506 |
| **3rd** | **`C04`** | **`racer-3` (Route 3)** | Bidirectional BFS over 5-Bit Packed Integer Words (`<= 50`-bit codes) & Flat Consume-Once Masked-Slot Hash Table | 7,116 B (190 L) | 1,307 / 1,307 | 506 / 506 |
| **4th** | **`C02`** | **`racer-4` (Route 4)** | Hamming-Heuristic Dial-Bucket A* with 80-Bit SWAR Hamming Packing, Position-Alphabet Pruning & Exact Stopping Bound | 7,936 B (272 L) | 1,307 / 1,307 | 506 / 506 |

### 45-Batch In-Process Timings (`p1-practice` + `p2-gates` + `arena_synth`, 5 Passes)

| Route (Blind ID) | Run Source | Med CPU (ms) | p95 CPU (ms) | Max CPU (ms) | Total CPU Med (ms) | Med Wall (ms) | p95 Wall (ms) | Max Wall (ms) | Total Wall Med (ms) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **`racer-1` / Route 1 (`C03`)** | Verifier rebench | 0.000 | 15.625 | 15.625 | **203.125** | **4.662** | **8.697** | **13.776** | **205.672** |
| **`racer-1` / Route 1 (`C03`)** | Builder arena | 0.000 | 15.625 | 15.625 | 203.125 | 4.529 | 8.378 | 13.279 | 203.523 |
| **`racer-2` / Route 2 (`C01`)** | Verifier rebench | 15.625 | 15.625 | 31.250 | 656.250 | 15.400 | 20.613 | 29.656 | 653.746 |
| **`racer-2` / Route 2 (`C01`)** | Builder arena | 15.625 | 15.625 | 15.625 | 546.875 | 12.599 | 17.572 | 22.056 | 563.147 |
| **`racer-3` / Route 3 (`C04`)** | Verifier rebench | 15.625 | 31.250 | 31.250 | 765.625 | 17.440 | 23.208 | 27.174 | 771.669 |
| **`racer-3` / Route 3 (`C04`)** | Builder arena | 15.625 | 28.125 | 31.250 | 718.750 | 15.794 | 21.454 | 32.357 | 731.604 |
| **`racer-4` / Route 4 (`C02`)** | Verifier rebench | 31.250 | 31.250 | 31.250 | 953.125 | 21.975 | 28.971 | 30.265 | 950.719 |
| **`racer-4` / Route 4 (`C02`)** | Builder arena | 15.625 | 31.250 | 31.250 | 875.000 | 20.642 | 26.697 | 27.924 | 865.706 |

### Full-File Subprocess Gross & Net Timings (Trimmed Mean of 5 Rounds, Verifier Rebench vs Builder Arena & Anti-Overfit)

Null-entry baselines: Verifier rebench `p1=15.625/25.495`, `p2=15.625/26.323`, `synth=26.042/27.956` (sum `57.292 ms` CPU / `79.774 ms` wall); Builder arena sum `52.083 ms` CPU / `71.769 ms` wall; Anti-Overfit (`anti_overfit_v1.json`) `20.833 ms` CPU / `27.267 ms` wall.

| Route (Blind ID) | `p1-practice` Gross / Net CPU (ms) | `p2-gates` Gross / Net CPU (ms) | `arena_synth` Gross / Net CPU (ms) | **Sum `p1+p2+synth` Net CPU / Net Wall (ms)** (Verifier) | **Sum `p1+p2+synth` Net CPU / Net Wall (ms)** (Builder) | **`anti_overfit` Gross / Net CPU (ms)** (Net Wall ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **`racer-1` / R1 (`C03`)** | 93.750 / **78.125** | 83.333 / **67.708** | 104.167 / **78.125** | **223.958 / 222.146** | 229.167 / 222.845 | 78.125 / **57.292** (48.284) |
| **`racer-2` / R2 (`C01`)** | 203.125 / 187.500 | 182.292 / 166.667 | 234.375 / 208.333 | 562.500 / 560.943 | 557.292 / 560.508 | 145.833 / 125.000 (121.533) |
| **`racer-3` / R3 (`C04`)** | 234.375 / 218.750 | 218.750 / 203.125 | 281.250 / 255.208 | 677.083 / 668.092 | 687.500 / 688.049 | 171.875 / 151.042 (147.166) |
| **`racer-4` / R4 (`C02`)** | 291.667 / 276.042 | 281.250 / 265.625 | 317.708 / 291.666 | 833.333 / 838.925 | 838.542 / 831.569 | 203.125 / 182.292 (186.827) |

**Alignment with Official Reference Hierarchy**: The empirical ranking (`Route 1 >> Route 2 > Route 3 > Route 4`) closely mirrors the competition rules' documented speed hierarchy: column-bitset bidirectional BFS (`Route 1`) avoids `O(L * N)` hash-table construction per case (`~3,000` insertions per 500-word dictionary in Routes 2–4), achieving a **2.51x** net CPU advantage over 2nd place (`Route 2`), **3.02x** over 3rd place (`Route 3`), and **3.72x** over 4th place (`Route 4`).

---

## 4. Genuine `v1 -> v2` Optimization Trajectory & Head-to-Head Numbers

### Phase Profiling of `v1` (`C03` / `racer-1`)
Instrumenting `v1` (`profile_v1.py`, mean over 5 passes) on `p1-practice.in` (`68.96 ms`) and `p2-gates.in` (`59.23 ms`) exposed three concrete CPython 3.13 CPU bottlenecks:

| Phase in `v1` | `p1-practice.in` (ms / %) | `p2-gates.in` (ms / %) | Root Cause |
| --- | ---: | ---: | --- |
| `data.split()` | 5.925 ms (8.6%) | 4.431 ms (7.5%) | Allocates ~192,000 individual `bytes` tokens across the file |
| Header slice + `words.index(end)` | 1.828 ms (2.7%) | 1.515 ms (2.6%) | List slicing + linear Python `bytes` comparisons per case |
| `b"".join` + `words.reverse` + `index(start)` | 2.414 ms (3.5%) | 2.207 ms (3.7%) | Redundant buffer copy, in-place list reversal, second linear scan |
| Eager `col_build` (`set(col)` + `translate` + `int(...,2)`) | **23.018 ms (33.4%)** | **20.868 ms (35.2%)** | `set(col)` costs `~7.4 ms` on `p1` (`~6.7 ms` on `p2`); builds `23,066` masks on `p1` (`19,415` on `p2`) even though BFS only queries `14,671` (`12,345`) — **36.4% wasted mask builds** |
| Bidirectional Bitset BFS loop | **34.952 ms (50.7%)** | **29.617 ms (50.0%)** | Full-width 500-bit `lsb = cur & -cur; cur ^= lsb` (3 ops/node), `seen_a/seen_b/dist_a/dist_b` bookkeeping, generic loop for `k = 5` (top frequency) and staying in `z`-update loop after `z` reaches `0` |

### Architectural Upgrades Stitched into `v2` via `edit_file`
- **`v1` (`v1_main.py`)**: `10,347` bytes, `309` lines, SHA-256 `0aa51da62ef05fc7dff935990df017f13bbda9f83830d1746333257e7b44dfff`
- **`v2` (`main.py`)**: `17,494` bytes, `447` lines, SHA-256 `754b20f27e1c60f6b587ae11baec25a19cee6c31df4eb1c4942a6ed5d4986ce7`

1. **Zero-`split()` Raw Byte-Offset Cursor & C `memmem` Fast Gate**: Normalizes CR/trailing-LF once, scans headers with `data.find(b"\n", pos)`, and operates on dictionary slices in place (`stride = L + 1`, `pos_end = pos + n * stride`). Checks `start == end` in `O(1)`, locates `END` and `START` via single C `memmem` calls (`data.find(b"\n" + word + b"\n", pos - 1, pos_end)`), and detects Hamming-1 in `O(1)` via XOR byte-span bit-length comparison — completely eliminating `split()`, `b"".join()`, `words.reverse()`, and `list.index()`.
2. **In-Place Stride Columns, Fast Constant/Sample Ordering & Lazy On-Demand Bitmasks**: Extracts each column directly via `col = data[pos + p : pos_end : stride]`, checks constant columns in C via `col.count(col[0]) == n` (`~1.4 ms` vs `~7.4 ms` for full `set(col)`), ranks active columns via 48-byte prefix diversity `-len(set(col[:48]))`, and builds `int(bytes.translate(col, trans[ch]), 2)` lazily on first query into a copied `[-1] * 123` list template (avoiding exception overhead from `KeyError` while eliminating unused mask builds). Note: `sorted(active)` is used rather than in-place list sorting to stay 100% free of the static shared-object suffix substring rule.
3. **Shrinking MSB Bit-Extraction, Single-`unvisited` BFS & `k = 2..5` + `z == 0` Unrolling**: Replaces 3 full-width LSB operations with 1 shrinking MSB operation (`bl = cur.bit_length(); cur ^= _BIT[bl]; wi = n - bl`), indexes L1-hot `col[wi]` directly, collapses `(seen_a, seen_b, dist_a, dist_b)` into a single `(unvisited, dist)` pair (`cand_pool = unvisited | front_b`, `unvisited ^= next_a`), unrolls `k = 2, 3, 4, 5`, and switches immediately to 1-op `o &= a` once `z == 0` for `k >= 5`.

### Head-to-Head Single-Core Benchmark: `v1` vs `v2` (Exact Same Run)

#### A. 45-Batch In-Process Comparison (`v2-verifier-bench.json`, 5 Passes)

| Version | Exactness | Med CPU (ms) | p95 CPU (ms) | Max CPU (ms) | Total CPU Med (ms) | Med Wall (ms) | p95 Wall (ms) | Max Wall (ms) | Total Wall Med (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **`v1`** | 1,307 / 1,307 | 0.000 | 15.625 | 15.625 | 218.750 | 4.712 | 8.856 | 13.958 | 205.149 |
| **`v2`** | **1,307 / 1,307** | **0.000** | **15.625** | **15.625** | **171.875** | **3.765** | **8.670** | 16.552 | **177.304** |
| **Delta (`v1 -> v2`)** | 100.0% | — | — | — | **-21.4% (`1.27x`)** | **-20.1% (`1.25x`)** | **-2.1%** | +18.6% | **-13.6% (`1.16x`)** |

#### B. Full-File Subprocess Gross & Net Comparison (`v2-verifier-bench.json` & `anti_overfit_v2.json`, Trimmed Mean of 5 Rounds)

Null-entry baselines: `v2-verifier-bench.json` (`p1=20.833/25.781`, `p2=20.833/26.407`, `synth=15.625/25.411`, sum=`57.291 ms` CPU / `77.599 ms` wall); `anti_overfit_v2.json` (`15.625 ms` CPU / `24.423 ms` wall).

| Dataset | `v1` Gross CPU / Wall (ms) | `v2` Gross CPU / Wall (ms) | `v1` Net CPU / Wall (ms) | `v2` Net CPU / Wall (ms) | Net CPU Reduction (Speedup) | Net Wall Reduction (Speedup) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `p1-practice.in` (433 cases) | 93.750 / 98.385 | **67.708 / 75.655** | 72.917 / 72.604 | **46.875 / 49.874** | **-35.7% (`1.56x`)** | **-31.3% (`1.46x`)** |
| `p2-gates.in` (341 cases) | 78.125 / 86.526 | **62.500 / 69.883** | 57.292 / 60.119 | **41.667 / 43.476** | **-27.3% (`1.37x`)** | **-27.7% (`1.38x`)** |
| `arena_synth.in` (512 cases) | 109.375 / 113.612 | **78.125 / 82.807** | 93.750 / 88.201 | **62.500 / 57.396** | **-33.3% (`1.50x`)** | **-34.9% (`1.54x`)** |
| **Sum (`p1 + p2 + synth`)** | **281.250 / 298.523** | **208.333 / 228.345** | **223.959 / 220.924** | **151.042 / 150.746** | **-32.6% (`1.48x`)** | **-31.8% (`1.47x`)** |
| `anti_overfit.in` (506 cases) | 72.917 / 80.185 | **46.875 / 53.888** | 57.292 / 55.762 | **31.250 / 29.465** | **-45.5% (`1.83x`)** | **-47.2% (`1.89x`)** |

- On `anti_overfit.in` in-process timing (5 passes): `v1` median CPU/wall = `46.875 / 46.223 ms` vs `v2` median CPU/wall = **`31.250 / 24.066 ms`** (**-47.9% wall**, **`1.92x`** speedup).
- Compared against the competition rules' published house reference net CPU baseline (`74 ms` on `p1-practice.in`, `59 ms` on `p2-gates.in`), `v2` clocks **`46.875 ms`** on `p1-practice.in` and **`41.667 ms`** on `p2-gates.in`, with gross wall time (`75.66 ms` / `69.88 ms`) staying ~**29x below** the `2,200 ms` per-test wall-clock cap.
- Exactness across all suites: **`1,813 / 1,813` (100.0%)** (`1,307/1,307` Arena + `506/506` Anti-Overfit + `5/5` formatting variants).

---

## 5. Determinism, Workspace Cleanliness & Static Compliance Evidence

### Official Local Grading (`makefun grade-local --driver process --worktree`)

| Version | Status | Valid | Score | Public Tests | `l1.reproduced` | `snapshot_sha256` | `result_sha256` |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
| `v1` | `finished` | `true` | **100 / 100** | **4 / 4** (`25/25` each) | `true` | `0303d1d3f8d430daa0b9dab7cd545676f8820b139cc1a8fae81746b1130e66e1` | `31bd8f75e71b90941960668a71cdb68153c70f45cd7b02020ea87bbd44cde154` |
| **`v2`** | `finished` | `true` | **100 / 100** | **4 / 4** (`25/25` each) | `true` | `966687a141659c2a4e5a8bebe7b2942dcc2b9d139070685c66ebdcba7010101a` | `4a71981c35fd15c5943b83bd6b9e783008c55665dbc8105e4db92818865e9c87` |

Both runs matched the exact same official `action_log_sha256` (`21418c5af6ef6d9131e6491e22ac5f9ba79c9f3035364121781850de4e63e51f`) and `dataset_sha256` (`2a9d5fc8b356758829780b93044a9ab24f934f66314426112a1634c3e921292d`).

### Dual-Run Byte-for-Byte Output SHA-256 Determinism (`v2`, `python -P -s -B`)

| Input File | Lines | Output Bytes | Run 1 & Run 2 SHA-256 (Identical) | Matches Reference Bytes |
| --- | ---: | ---: | --- | --- |
| `ex1-brief.in` | 2 | 5 | `735b689658cbd2440f623c66f8a6addc1954289bbdc31ae8639e22ef2d7f5a20` | `true` |
| `ex2-edges.in` | 19 | 49 | `9c935fe164b139086832a409987d0302401e94e3841604afddcaed42a0298b58` | `true` |
| `p1-practice.in` | 433 | 1,192 | `622dc6a3e5551da5af564dd12eaa820c0c2d04c49334787d71845351603fa1f3` | `true` |
| `p2-gates.in` | 341 | 963 | `e3e4dd8d3ce9c4a851fea79622cc936360d7b95ede8e88a212980b03ce543d9c` | `true` |
| `arena_synth.in` | 512 | 1,396 | `e871e3d242bd71e6562f3429551875ecd8428b2c445ce4ad0c3a20afcdb5c9da` | `true` |
| `anti_overfit.in` | 506 | 1,323 | `de0756bfe52b6bb6df0b98559d2a4026e81d6d2593f4c0f7e4f6d0fd660a9eb3` | `true` |

### Static Compliance & Repository Hygiene
- **Imports**: `main.py` imports **only `os`** at module top level (`sys` is imported lazily only in the non-sandbox `stdin` fallback branch).
- **Forbidden Loader / Native Extension Scan**: `0` hits across `main.py`, `LICENSE`, and `REPORT.md`.
- **Desensitization & Workspace Cleanliness**: Zero host paths, zero OS usernames, zero secret/account keywords, zero `.git`/`__pycache__`/`.pyc`/scratch artifacts in the submission directory.
- **Final Repository Manifest** (`<< 1,048,576` B cap):
  - `LICENSE` (`1,086` B, MIT)
  - `main.py` (`17,494` B, `447` lines, SHA-256 `754b20f27e1c60f6b587ae11baec25a19cee6c31df4eb1c4942a6ed5d4986ce7`)
  - `REPORT.md` (this verification and optimization report)
