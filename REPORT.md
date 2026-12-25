# Headless Swarm Bounty Report — `setcover-blitz-helium-race-b`

- **Bounty:** `u-bryanphan-set-cover-blitz-minimum-subsets-in-least-bce0e499` (*Set Cover Blitz: Minimum Subsets in Least CPU*)
- **Opened / Deadline:** `2026-12-24T13:43:34Z` – `2026-12-28T16:00:00Z` (`2026-12-29 00:00 CST`), `entryFeeUsd = null` (`$0.00` free entry, `$2.01` USDC prize pool across top 3 places: `$1.00 / $0.60 / $0.41`)
- **Official Gate & Spec Verified:** `program/v1` (`python3 -P -s /bot/main.py`, Python 3.13 standard library only, 1 CPU, 1024 MB RAM, 64 PIDs, 1.7s wall-clock cap per batch file including Python startup, no network, source-only repository `<= 1,048,576` bytes / `1 MiB`), per-case file I/O reading `<id>.in` from `MAKEFUN_INPUT_DIR` (fallback `"/input"`) and writing `T` exact minimum subset counts (or `-1` if uncoverable) to `<id>.out` in `MAKEFUN_OUTPUT_DIR` (fallback `"/output"`), ranked by lowest trimmed-mean CPU time (`cpu_us`) net of a null-entry control
- **Deliverables:** `main.py` (`19,891` bytes, SHA-256 `c14a252d786fd97cf103cd5ae68c76f9156f28c2a45aaae4dfe332ba045173e2`), `LICENSE` (`1,086` bytes, MIT, SHA-256 `d7adaeac415472ab1cdf19beca4c36e1bebaffa5f37b44327f561a6e96158386`), `REPORT.md`
- **Swarm Topology (`Route=HELIUM`, Speed Template B — 4 Isolated Helium Code Routes + Single-Core Builder Arena + Neon XHigh Blind Verifier & Multi-Route `v2` Stitcher):**
  - Headless `agy.exe --no-server --model gemini-4-carbon-high --settings settings.json --output-format stream-json --print-timeout 25m` (no `--dangerously-skip-permissions`; `toolPermission: "always-proceed"`, `permissions.deny` sealing MCP and sensitive paths; global MCP disabled)
  - `coordinator`: `gemini-4-carbon-high` (`e5da5a71-fdca-422e-8896-032c677d6e4d`)
  - Simultaneous 4-route candidate generation (`1` `swarm add` call with `tasks` of length `4`): `racer-1`, `racer-2`, `racer-3`, `racer-4` on `gemini-helium-high` (strict isolation: zero file reads/writes, zero shell/Python commands, zero cross-reading board posts; complete standalone Python 3.13 solver returned via `post_message`)
  - Builder & hot-loop refinement (`builder`, `builder-opt` on `gemini-helium-high`): single-core CPython 3.13.16 `-P -s -B` local 12-batch arena across all 4 official public examples (`153` instances) and 8 seeded synthetic hidden-maker batches (`480` instances, `Random(20261226)`), official sealed house scorer `program/scorer/main.ts` validation, `v1` deployment, followed by substantive `v2` multi-route stitch & `O(1)` top-4 gain `budget == 3, 4` hot-loop capacity-pruning `edit_file` refinements and 12-batch single-core head-to-head re-benchmarks
  - Blind `verifier-3`: `gemini-4-neon-xhigh` (`cae26088-f83a-4c3c-8956-de7a7c60feb5`; true-blind ranking of non-identity deranged `C01..C04` completely stripped of author/route labels, CPython 3.13 hotspot diagnosis of `v1`, substantive `v1 -> v2` multi-route stitch combining `C01`, `C02`, and `C03`, and read-only final gate & determinism sign-off `FINAL_VERIFICATION_PASSED`)
  - All swarm workers terminated via `swarm kill` prior to clean coordinator exit (`100%` `killed: true`, `exit_code = 0`, `status: "SUCCESS"`, `stderr = 0` bytes).

---

## 1. Final Stitched & Hot-Loop Refined `v2` Architecture vs. `v1` Arena Winner (`main.py`)

| Metric (Single-Core CPython 3.13.16 `-P -s -B`, `633` Instances / `12` Batches) | `v1` Arena Winner (`C03` / `racer-1`, `14,801` B) | Final Stitched `v2` (`main.py`, `19,891` B) | Improvement (`v1 -> v2`) |
| --- | --- | --- | --- |
| **Cold Imports (`python3 -P -s`)** | `os` only | **`os` only** (`_O_BINARY` + `memoryview` write + `_BITS` table) | Minimal startup tax across all 10 hidden runs |
| **Exact Reduction & Decomposition** | `O(M^2)` subset dominance before forced-element peeling, single monolithic component | **`O(M)` `once & ~twice` unit-core peeling before `strict_end` subset & element dominance + bipartite connected-component split** | Peels forced subsets & splits independent components prior to search |
| **Element Representation & Greedy Upper Bound** | `.bit_length() - 1` indexing + per-step `set()` / double `sorted()` / `O(M^2)` `has_two_cover` rebuilds | **Zero-index-conversion single-bit keys (`b = c & -c`: `elem_cov[b]`, `elem_subs[b]`, `elem_reach[b]`) + in-place bitmask max-gain & MRV greedy with `common &= elem_cov[b]` 2-cover lookahead** | Eliminates per-step set/sort allocations & index conversions |
| **Leaf Collapse & `IDA*` Capacity Pruning** | `budget == 1` bitwise AND (`budget == 2` recursed to `budget == 1`) + `sorted(gains)` on all internal nodes | **Collapsed `budget == 1` & unit-propagated `budget == 2` leaves + `O(1)` top-4 (`max1..max4`) zero-sort capacity bounds for `budget == 3, 4` + 4-line `elem_reach[b]` & MRV packing LBs + `min_req` & `pack_d == budget` domain collapse** | Collapses bottom 2 tree levels & eliminates `sorted(gains)` on ~80% of internal nodes |
| **12-Batch Subprocess Net CPU (`ms`, Competition Metric)** | `1,635.417 ms` | **`1,437.500 ms`** | **`1.138x` faster (`-197.917 ms`, `-12.1%`)** |
| **12-Batch Subprocess Net Wall (`ms`)** | `1,613.797 ms` | **`1,425.993 ms`** | **`1.132x` faster (`-187.804 ms`, `-11.6%`)** |
| **12-Batch In-Process Pure Solver CPU (`ms`)** | `1,734.375 ms` | **`1,546.875 ms`** | **`1.121x` faster (`-187.500 ms`, `-10.8%`)** |
| **Worst-Case Batch (`p2-large`) Subprocess Wall (`ms`)** | `366.117 ms` | **`323.485 ms`** | **`1.132x` faster (`5.26x` below `1,700 ms` cap)** |
| **Max Single-Run Subprocess Wall Across 60 Runs (`ms`)** | `369.924 ms` | **`331.452 ms`** | **`5.13x` below `1,700 ms` per-batch cap** |

---

## 2. Four-Route Isolated Helium Pool, Sealed Blind Key (`C01..C04`) & Single-Core Arena

### Sealed Non-Identity Derangement (`C01..C04` <-> `racer-1..4`)

`coordinator` applied a strict non-identity derangement (`C01 = R2`, `C02 = R4`, `C03 = R1`, `C04 = R3`) stripped of all worker names, post numbers, and route labels before blind evaluation:

| Blind ID | Drafter (`gemini-helium-high`) | Algorithmic Route | Official Scorer (`4` Batches, `153` Cases) | Synthetic (`8` Batches, `480` Cases) | Phase 2 In-Proc CPU (`ms`) | Phase 2 Subproc Net CPU (`ms`) | Phase 2 Max Batch Wall (`ms`) | Blind Rank (`Neon XHigh`) |
| :---: | --- | --- | :---: | :---: | ---: | ---: | ---: | :---: |
| **`C03`** | `racer-1` *(Route 1, `v1`)* | Fixpoint dual-dominance + forced-core reduction + 64-bit `cov[e]` `IDA*` + `min_req = need - prev_sum` dynamic subset elimination | **`100/100` (`4/4`)** | **`8/8` (`480/480`)** | `1,921.875` | **`1,661.458`** | **`373.479`** | **`1st`** |
| **`C02`** | `racer-4` *(Route 4)* | Power-of-two bit-keyed (`b = rem & -rem`) zero-index-conversion tables + `elem_reach[b]` packing LB + `budget == 1, 2` collapse | **`100/100` (`4/4`)** | **`8/8` (`480/480`)** | **`1,875.000`** | `1,666.667` | `424.786` | **`2nd`** |
| **`C01`** | `racer-2` *(Route 2)* | `once & ~twice` core + bipartite component split + 4-pass rarity greedy + bounded two-tier failed-budget transposition table | **`100/100` (`4/4`)** | **`8/8` (`480/480`)** | `2,666.667` | `2,307.292` | `569.743` | **`3rd`** |
| **`C04`** | `racer-3` *(Route 3)* | Compact bit remapping + `k=1,2,3` endpoint check + `U_red <= 16` frontier BFS + `budget == 2` accelerator | `25/100` (`1/4`) | `3/8` (`17` `+1` diffs) | — | — | — | **`4th`** *(disqualified)* |

### Per-Batch `v1` vs `v2` Head-to-Head Breakdown (`1` Warmup + `5` Timed Rounds Trimmed Mean, `ms`)

| Batch ID (`T` Instances) | Distribution Profile (`RULES.txt` Public & 7 Hidden Makers Mirror) | `v1` In-Proc Wall (`ms`) | `v2` In-Proc Wall (`ms`) | `v1` Subproc Raw Wall / CPU (`ms`) | `v2` Subproc Raw Wall / CPU (`ms`) |
| --- | --- | ---: | ---: | ---: | ---: |
| `ex1-brief` (`T=2`) | Public listing sample (`U=5,4`; answers `2, -1`) | `0.989` | **`0.891`** | `28.880` / `26.042` | `29.746` / **`20.833`** |
| `ex2-edges` (`T=40`) | Public 12 sealed edge cases + mixed hidden-maker draws | `111.763` | **`108.970`** | `134.683` / `140.625` | **`121.982` / `114.583`** |
| `p1-practice` (`T=62`) | Public mixed hidden-distribution practice batch | `324.780` | **`314.461`** | `340.050` / `338.542` | **`298.744` / `296.875`** |
| `p2-large` (`T=49`) | Public heavy batch (`U=40, M=54..64` wherever maker permits) | `371.705` | **`329.809`** | `366.117` / `359.375` | **`323.485` / `312.500`** |
| `syn1_sizes` (`T=60`) | Uniform random subset sizes (`2..10`, `U=30..40, M=42..64`) | `182.388` | **`147.487`** | `189.037` / `187.500` | **`168.691` / `177.083`** |
| `syn2_chance` (`T=60`) | Bernoulli element inclusion `p in [0.08, 0.24]` (with `k=0` empties) | `112.941` | **`89.491`** | `131.815` / `125.000` | **`109.540` / `109.375`** |
| `syn3_hidden_covers` (`T=60`) | Planted `5..11`-part disjoint covers + single-element perturbations | **`94.234`** | `100.791` | **`119.716` / `109.375`** | `124.736` / `125.000` |
| `syn4_neighborhoods` (`T=60`) | Nearly regular graph (`deg 3..7`) closed neighborhoods + random subsets | `190.406` | **`181.736`** | `212.700` / `203.125` | **`199.723` / `197.917`** |
| `syn5_fixed_count` (`T=60`) | Regular column degree (`3..6` subsets per element) + impossible `-1` draws | `114.555` | **`85.131`** | `135.650` / `130.208` | **`112.483` / `104.167`** |
| `syn6_figures` (`T=60`) | Projective planes, `3^3`/`2^5` Hamming-1 balls, Steiner triples, grid moves | `64.492` | **`55.618`** | `88.042` / `78.125` | **`81.471` / `72.917`** |
| `syn7_small_and_edges` (`T=64`) | `U, M in 1..24` (`70` `U<=18` cases verified vs `2^U` BFS oracle) + edge traps | `3.775` | **`3.556`** | **`32.028` / `20.833`** | `32.694` / `26.042` |
| `syn8_antigreedy_heavy` (`T=56`) | Hard `U=34..40, M=50..64` anti-greedy traps where greedy overshoots optimal | `111.299` | **`94.699`** | `131.381` / `130.208` | **`117.755` / `114.583`** |

*(Null-entry control `pass` median across 12 subprocess batches: `300.281 ms` wall / `234.375 ms` CPU.)*

---

## 3. Verifier True-Blind Audit & Gate Sign-Off (`Gemini Neon XHigh`)

- **True-Blind Evaluation (`verifier-3`, `gemini-4-neon-xhigh`, Zero Author/Route Metadata):**
  - Ranked **`1st: C03` (`v1`)**, **`2nd: C02`**, **`3rd: C01`**, **`4th: C04`** without reading peer board posts.
  - Stitched `C01`'s `once & ~twice` O(M) unit propagation, connected-component decomposition, and `pack_d == budget -> avail = forb` domain collapse (omitting `C01`'s slow transposition dicts) + `C02`'s single-bit (`b = c & -c`) incidence tables, 4-line `elem_reach[b]` packing LB, in-place bitmask greedy passes, and `budget == 2` leaf collapse + `C03`'s `strict_end` dual dominance and `min_req = rem_cnt - prev_sum` dynamic subset elimination.
  - Iterative `edit_file` refinements eliminated list `.sort(...)` in favor of `sorted(...)` and replaced `sorted(gains, reverse=True)` on `budget == 3` and `budget == 4` internal DFS nodes (`~80%` of internal search nodes above `budget == 2` leaves) with `O(1)` integer `max1 >= max2 >= max3 >= max4` capacity tracking.
- **Official Scorer, Determinism & Static Hygiene Verification:**
  - **Official Sealed House Scorer (`program/scorer/main.ts`, `scorer_sha256 = 79a9a1f6b243502341af3edbb09c787d59cc984f04dc9fd8f8bcb25c0fdbd0dc`):** **`{"passed": 1, "score": 100, "tests_passed": 4, "tests_total": 4}`** on both `v1` and `v2`, plus `480/480` exact match on all 8 synthetic hidden-maker batches (`633/633` total instances).
  - **Dual-Run Determinism:** Byte-for-byte identical SHA-256 across independent runs and `exact_lf_match: true` against `examples/reference/*.out` (`ex1-brief`: `3e3ca102...`, `ex2-edges`: `b7a6a73b...`, `p1-practice`: `deb09488...`, `p2-large`: `49206c14...`), `0` bytes on `stdout`/`stderr`, default `"/input"` and `"/output"` fallback verified.
  - **Source & Size Compliance:** AST imports strictly `["os"]`; `0` occurrences anywhere in `main.py` or `LICENSE` of forbidden substrings (`ctypes`, `_ctypes`, `cffi`, `ExtensionFileLoader`, `create_dynamic`, `.so`); valid 2026 MIT `LICENSE` (`SPDX-License-Identifier: MIT`).

---

## 4. Swarm Provenance, Process Tree & Memory Recovery Audit

### Swarm Sessions (Post-Exit Disk Verification)

| Member | Role | Applied Model | Final State | `conversation_id` | `transcript.jsonl` Path | Transcript Size |
| --- | --- | --- | --- | --- | --- | ---: |
| `coordinator` | coordinator | `gemini-4-carbon-high` | exited (`rc=0`, `SUCCESS`) | `e5da5a71-fdca-422e-8896-032c677d6e4d` | `~/.gemini/antigravity-cli/brain/e5da5a71-fdca-422e-8896-032c677d6e4d/.system_generated/logs/transcript.jsonl` | `622,329` bytes |
| `racer-1` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `2a6e2423-ecdb-4412-a889-5aaf31899291` | `~/.gemini/antigravity-cli/brain/2a6e2423-ecdb-4412-a889-5aaf31899291/.system_generated/logs/transcript.jsonl` | `11,446` bytes |
| `racer-2` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `78f5270c-a91b-4e15-8f4d-68fcbd0a850e` | `~/.gemini/antigravity-cli/brain/78f5270c-a91b-4e15-8f4d-68fcbd0a850e/.system_generated/logs/transcript.jsonl` | `11,493` bytes |
| `racer-3` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `bd77d9f2-c2c5-4091-8ffc-c9e18b6a63ad` | `~/.gemini/antigravity-cli/brain/bd77d9f2-c2c5-4091-8ffc-c9e18b6a63ad/.system_generated/logs/transcript.jsonl` | `11,470` bytes |
| `racer-4` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `ba61c467-905f-4464-b669-3607fff72dfb` | `~/.gemini/antigravity-cli/brain/ba61c467-905f-4464-b669-3607fff72dfb/.system_generated/logs/transcript.jsonl` | `11,464` bytes |
| `builder` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `dabf8b7c-7ce8-4d99-8699-a711de3cf351` | `~/.gemini/antigravity-cli/brain/dabf8b7c-7ce8-4d99-8699-a711de3cf351/.system_generated/logs/transcript.jsonl` | `117,567` bytes |
| `verifier` | worker (superseded) | `gemini-4-neon-xhigh` | `KILLED` (`killed: true`) | `c5a0d5f7-7df2-451c-84f4-960ed4b1bb1d` | `~/.gemini/antigravity-cli/brain/c5a0d5f7-7df2-451c-84f4-960ed4b1bb1d/.system_generated/logs/transcript.jsonl` | `22,327` bytes |
| `verifier-2` | worker (superseded) | `gemini-4-neon-xhigh` | `KILLED` (`killed: true`) | `2d42b6f9-dd3f-4526-84c9-881dff708a80` | `~/.gemini/antigravity-cli/brain/2d42b6f9-dd3f-4526-84c9-881dff708a80/.system_generated/logs/transcript.jsonl` | `34,380` bytes |
| `verifier-3` | worker (final sign-off) | `gemini-4-neon-xhigh` | `KILLED` (`killed: true`) | `cae26088-f83a-4c3c-8956-de7a7c60feb5` | `~/.gemini/antigravity-cli/brain/cae26088-f83a-4c3c-8956-de7a7c60feb5/.system_generated/logs/transcript.jsonl` | `74,203` bytes |
| `builder-opt` | worker (hot-loop opt) | `gemini-helium-high` | `KILLED` (`killed: true`) | `09d99529-5578-4aab-8a32-36502210c79d` | `~/.gemini/antigravity-cli/brain/09d99529-5578-4aab-8a32-36502210c79d/.system_generated/logs/transcript.jsonl` | `~18,000` bytes |

### Process Tree, System Memory Readings & Post-Exit Subprocess Recycling (`2,019` Total WMI Samples @ 2s Interval)

- **Strictly Serial Single-Instance Headless Execution (`agy.exe --no-server`, never more than 1 active instance, `TotalVisibleMemory = 15,583.4 MB`):**
  - **Initial & 4th-Route Pre-Launch Memory Gate Readings:** `3,432.7 MB` (`3.35 GB`) initial -> `3,550.1 MB` (`3.47 GB`) kit verification -> `2,505.5 MB` (`2.45 GB > 2.20 GB` gate) at Segment 1 launch.
  - **Serial Coordinator Execution (`e5da5a71-fdca-422e-8896-032c677d6e4d`):**
    - Segment 1 (`RootPID 42292`): `578` WMI samples (`1,504.1s`), `85` cumulative tree PIDs, peak tree working set `507.2 MB`, pre-launch free `2,558.2 MB`, min free `1,083.9 MB`, post-exit free `4,114.0 MB` (`4.02 GB`), `LingeringAfter3s = 0`.
    - Segment 2 (`RootPID 21800`, `-r e5da5a71`): `589` WMI samples (`1,503.5s`), `3` cumulative tree PIDs, peak tree working set `326.5 MB`, pre-launch free `3,397.3 MB`, min free `2,454.8 MB`, post-exit free `4,962.7 MB` (`4.85 GB`), `LingeringAfter3s = 0`.
    - Segment 3 (`RootPID 6668`, `-r e5da5a71`): `590` WMI samples (`1,504.1s`), `84` cumulative tree PIDs, peak tree working set `429.6 MB`, pre-launch free `4,973.4 MB`, min free `3,680.6 MB`, post-exit free `4,383.1 MB` (`4.28 GB`), `LingeringAfter3s = 0`.
    - Segment 4 (`RootPID 55184`, `-r e5da5a71`): `207` WMI samples (`536.8s`), `30` cumulative tree PIDs, peak tree working set `469.8 MB`, pre-launch free `4,411.4 MB`, min free `3,801.3 MB`, post-exit free `4,113.4 MB` (`4.02 GB`), `LingeringAfter3s = 0`.
    - Segment 5 (`RootPID 47976`, `-r e5da5a71`, `exit_code = 0`, `SUCCESS`): `55` WMI samples (`158.2s`), `17` cumulative tree PIDs, peak tree working set `454.5 MB`, pre-launch free `4,107.2 MB`, min free `3,603.3 MB`, post-exit free `3,972.3 MB` (`3.88 GB`), `LingeringAfter3s = 0`.
  - **Forbidden Sidecar & Host Safety Audit:** `0` forbidden sidecars (`notebooklm`, `stitch`, `xiaohongshu`, `cua-driver`, `colab` = `0` spawned processes); `LingeringAfter3s = 0`, `ReclaimedResiduals = 0`, `UnreclaimedResiduals = 0`; `0` live processes remaining under any task `RootPID`; zero sibling sessions or host windows touched.
