# Headless Swarm Bounty Report — `rle-python313-race-b`

- **Bounty:** `u-anhtan7d123-fastest-run-length-decoder-in-python-3-046114c8` (*Fastest Run-Length Decoder in Python 3.13*)
- **Opened / Deadline:** `2026-12-23T14:21:55Z` – `2026-12-26T15:00:00Z` (`2026-12-26 23:00 CST`)
- **Official Gate & Spec Verified:** `program/v1` (`python3 -P -s /bot/main.py`, Python 3.13 standard library only, 1 CPU, 1024 MB RAM, 1.3s wall-clock cap per test case, no network, source-only repository `<= 1,048,576` bytes / `1 MiB`), per-case file I/O reading `<id>.in` from `MAKEFUN_INPUT_DIR` (fallback `"/input"`) and writing exact decoded lowercase ASCII bytes plus one trailing LF (`0x0A`) to `<id>.out` in `MAKEFUN_OUTPUT_DIR` (fallback `"/output"`), ranked by lowest trimmed-mean CPU time (`cpu_us`) net of a null-entry control
- **Deliverables:** `main.py` (`4,901` bytes), `LICENSE` (`1,086` bytes, MIT), `REPORT.md`
- **Swarm Topology (RACE Template B — 4 Isolated Helium Code Routes + Single-Core Builder Arena + Neon XHigh Blind Verifier & `v2` Stitcher):**
  - Headless `agy.exe --no-server --model gemini-4-carbon-high --settings settings.json --output-format stream-json` (no `--dangerously-skip-permissions`; `toolPermission: "always-proceed"`, `permissions.deny` sealing MCP and sensitive paths; global MCP disabled)
  - `coordinator`: `gemini-4-carbon-high`
  - Simultaneous 4-route candidate generation (`1` `swarm add` call with `tasks` of length `4`): `racer-1`, `racer-2`, `racer-3`, `racer-4` on `gemini-helium-high` (strict isolation: zero file reads/writes, zero shell/Python commands, zero cross-reading board posts; complete candidate Python 3.13 code returned as plain text)
  - Unique `builder`: `gemini-helium-high` (single-core Python 3.13 `-P -s -B` local arena benchmark across all 6 official public examples and 10 seeded synthetic hidden-distribution cases, `v1` deployment & live verification, followed by substantive `v2` application via `edit_file` & single-core head-to-head re-benchmark)
  - `verifier`: `gemini-4-neon-xhigh` (true-blind ranking of anonymized `C01..C04` completely stripped of author/route labels, CPython 3.13 bottleneck diagnosis of `v1`, substantive `v1 -> v2` multi-route stitch & micro-benchmark, and independent final single-core gate & speed verification)
  - All `6` swarm workers terminated via `swarm kill` prior to clean coordinator exit (`6/6` `killed: true`, `exit_code = 0`, `status: "SUCCESS"`, `stderr = 0` bytes).

---

## 1. Final `v2` Architecture vs. `v1` Arena Winner (`main.py`)

| Metric | `v1` Arena Winner (`C04` / Route 3) | Final Stitched `v2` (`main.py`, `4,901` bytes) | Improvement (`v1 -> v2`) |
| --- | --- | --- | --- |
| **Cold Imports (`python3 -P -s`)** | `os`, `itertools`, `operator` (`operator.py` wrapper overhead) | **`os`, `sys` only** (both preloaded at CPython 3.13 startup, `~0.001 ms`) | Eliminates `~0.57 ms` cold-import tax per process (`~5.7 ms` / 10 cases) |
| **1-Digit & Sparse Multi-Digit Fast Path** | Full whitespace `.split(b" ")` + per-token dict lookup | **Fixed-width `uint16` `memoryview.cast("H")` + 234-entry endian-aware `list` + C `bytes.translate(_CLASS_TBL).find(b"DD")`** | Skips `.split()` sub-slice allocation & dict hashing on pure/96.8%+ 1-digit inputs |
| **General Multi-Digit Run Expansion** | Upfront `26 x 32 = 832` dict entries + `dict.get` + `TypeError` retry on counts `> 32` | **26 lazy `_RunDict(dict)` (`__slots__ = ()`, `__missing__`) in 123-slot `list` (`METH_O` vectorcall `map(dict.__getitem__, ...)`)** | Zero `TypeError` double-pass cliff; mathematically bounded `<= 7,198` misses (`<= 1 MB`) |
| **Syscall Binary I/O** | `os.open` / `os.fstat` / `os.read` / `os.write` (`O_BINARY`) | **`os.open` / `os.fstat` / `os.read` / `os.write` (`O_BINARY`) + defensive `\r`/LF trim** | Exact byte-for-byte LF output (`0x0A`), zero `BufferedReader`/`TextIOWrapper` overhead |
| **`p1-practice` (`72k` pairs -> `523,209` B)** | `10.665 ms` wall (`12.500 ms` CPU) | **`7.160 ms` wall (`6.250 ms` CPU; `6.716 ms` independent check)** | **`1.49x` faster (`-32.9%`)** |
| **`p2-large` (`100k` pairs -> `1,000,001` B)** | `12.411 ms` wall (`15.625 ms` CPU) | **`6.352 ms` wall (`9.375 ms` CPU; `5.947 ms` independent check)** | **`1.95x` faster (`-48.8%`)** |
| **12-Case Arena Total (`p1 + p2 + syn10`)** | `137.129 ms` wall / `137.500 ms` CPU | **`98.540 ms` wall / `100.000 ms` CPU** | **`1.392x` wall (`-28.1%`) / `1.375x` CPU** |
| **10-Case Subprocess Batch Net of Null Control** | `119.61 ms` trimmed (`121.56 ms` median) | **`99.48 ms` trimmed (`96.93 ms` median)** | **`1.202x` trimmed (`-16.8%`) / `1.254x` median (`-20.3%`)** |

---

## 2. Four-Route Isolated Helium Pool, Sealed Blind Key (`C01..C04`) & Single-Core Arena

### Sealed Non-Identity Blind Key (`C01..C04` <-> `racer-1..4`)

`coordinator` applied a strict non-identity derangement (`C01 = R2`, `C02 = R4`, `C03 = R1`, `C04 = R3`) stripped of all worker names and route numbers before `verifier` entered at board `#8`:

| Blind ID | Drafter (`gemini-helium-high`) | Algorithmic Route | Official `6/6` | Synthetic `10/10` | `all12` CPU / Wall (ms) | 10-Case Subprocess Net Mean (ms) | Blind Rank |
| :---: | --- | --- | :---: | :---: | ---: | ---: | :---: |
| **`C04`** | `racer-3` *(Route 3, `v1`)* | `itertools`/`operator` C pipeline + `(letter, b"1"..b"32")` run cache + adaptive fallback + `os.open`/`os.read`/`os.write` | `6/6` | `10/10` | **`150.000 / 147.371`** | `136.06` | **`1st`** |
| **`C01`** | `racer-2` *(Route 2)* | Raw `bytes.translate` + `bytes.split` + 256-entry `SINGLE_BYTES` table + `map(operator.mul, ...)` + raw binary syscalls | `6/6` | `10/10` | `162.500 / 164.621` | `139.27` | **`2nd`** |
| **`C03`** | `racer-1` *(Route 1)* | Compact-ASCII `decode("ascii")` + 123-slot `str.translate` + `"".join(map(str.__mul__, letters, counts)).encode("ascii")` | `6/6` | `10/10` | `184.375 / 181.566` | **`128.87`** *(cold-import best)* | **`3rd`** |
| **`C02`** | `racer-4` *(Route 4)* | Pure `import os` single-pass local-variable byte scanner with unrolled 1-digit & 2-digit branches and `CHR_BYTES` tuple | `6/6` | `10/10` | `187.500 / 186.417` | `166.43` | **`4th`** |

### Per-Case `v1` vs `v2` Synthetic Hidden-Distribution Mirror (`Random(20261226)`, Trimmed-Mean Wall ms)

| Case ID | Distribution Profile (`RULES.txt` Hidden Pack Mirror) | `v1` (`C04` ms) | `v2` (Stitched ms) | Speedup (`v1 / v2`) |
| --- | --- | ---: | ---: | :---: |
| `s01-1-pair` | `1` pair -> `1,000,000` letters | **0.935** | 1.020 | `0.92x` |
| `s02-mostly-ones` | `100,000` pairs (~90% count `1`, rest `2..60` & `100..5000`) | 12.777 | **8.574** | **`1.49x` (`-32.9%`)** |
| `s03-one-digit` | `95,000` pairs (`1..9` uniform + sparse multi-digit) | 9.138 | **6.388** | **`1.43x` (`-30.1%`)** |
| `s04-two-digits` | `85,000` pairs (`10..13` + 5% `1..9` + sparse `100..3000`) | 12.254 | **10.492** | **`1.17x` (`-14.4%`)** |
| `s05-long-tail` | `80,000` pairs (`1/k >= k` heavy tail up to `20,000`) | 10.172 | **4.541** | **`2.24x` (`-55.4%`)** |
| `s06-rep-adj` | `100,000` pairs (~50% adjacent identical letters) | 11.484 | **10.616** | **`1.08x` (`-7.6%`)** |
| `s07-few-letters` | `90,000` pairs (`3` dominant letters, `1..12` + `100..5000`) | 12.024 | **10.999** | **`1.09x` (`-8.5%`)** |
| `s08-zeros` | `90,000` pairs (`1..9` + counts containing `'0'` & thousands) | 14.630 | **9.998** | **`1.46x` (`-31.7%`)** |
| `s09-alt-stretch` | `90,000` pairs (alternating `1..3` & `20..400` stretches) | 13.132 | **8.413** | **`1.56x` (`-35.9%`)** |
| `s10-both-caps` | `100,000` pairs -> `1,000,000` letters (both caps hit) | 14.774 | **12.585** | **`1.17x` (`-14.8%`)** |

---

## 3. Verifier True-Blind Audit & Independent Final Gate Verification (`Gemini Neon XHigh`)

- **True-Blind Evaluation (`verifier`, `gemini-4-neon-xhigh`, Zero Author/Route Metadata):**
  - Ranked **`1st: C04` (`v1`)**, **`2nd: C01`**, **`3rd: C03`**, **`4th: C02`** without reading board posts `< #8`.
  - Stitched **`C03`'s minimal cold-import footprint (`os`/`sys` only)** + **`C01`'s zero-retry single-pass cleanliness** + **`C04`'s dictionary memoization upgraded to `METH_O` `list.__getitem__` + lazy `_RunDict.__missing__`** + a new **`uint16` `memoryview.cast("H")` + `_CLASS_TBL.find(b"DD")` C-block decoder** for 1-digit and sparse-multi-digit distributions (`p2-large`, `s02`, `s03`, `s05`).
- **Independent Final Verification (`python3.13 -P -s -B main.py`):**
  - **Official `6/6` Public Examples (`ex1-brief`, `ex2-brief`, `ex3-one-pair`, `ex4-edges`, `p1-practice`, `p2-large`):** `6/6` exit code `0`, empty `stdout`/`stderr`, exact SHA-256 byte-for-byte match against `examples/reference/*.out`, `14.708 ms` total in-process wall time (`27.74 ms` total net subprocess time across all 6 cases — `< 2.6%` of the `1,300 ms` per-case wall cap).
  - **Determinism & Edge Contracts:** Dual-run `p2-large` byte-identical (`1,000,001` bytes, `sha256 = 8dff66dc64b320ed8364d672f3a7a1ca1abe12a7a1918597eed08f8875fe712d`, trailing `0x0A`, zero `0x0D`); `5/5` edge tests (`a2a3\n` adjacent identical letters, CRLF tolerance, missing trailing LF, pure `u16`, sparse multi-digit `u16`) and `"/input"` / `"/output"` default fallback verified.
  - **Source & Size Compliance:** Zero occurrences of forbidden substrings (`ctypes`, `_ctypes`, `cffi`, `ExtensionFileLoader`, `create_dynamic`, `.so`); AST imports strictly `['os', 'sys']`; valid 2026 MIT `LICENSE` (`SPDX-License-Identifier: MIT`).

---

## 4. Swarm Provenance, Process Tree & Memory Recovery Audit

### Swarm Sessions (Post-Exit Disk Verification)

| Member | Role | Applied Model | Final State | `conversation_id` | `transcript.jsonl` Path | Transcript Size |
| --- | --- | --- | --- | --- | --- | ---: |
| `coordinator` | coordinator | `gemini-4-carbon-high` | exited (`rc=0`, `SUCCESS`) | `f4ac1fd6-7f9c-4871-b760-b6de41d51216` | `~/.gemini/antigravity-cli/brain/f4ac1fd6-7f9c-4871-b760-b6de41d51216/.system_generated/logs/transcript.jsonl` | `120,764` bytes |
| `racer-1` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `7fc7d177-7481-4961-b2f3-aa4d8725f7b0` | `~/.gemini/antigravity-cli/brain/7fc7d177-7481-4961-b2f3-aa4d8725f7b0/.system_generated/logs/transcript.jsonl` | `11,563` bytes |
| `racer-2` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `c00fdd55-e990-492f-85c5-26aa2b957158` | `~/.gemini/antigravity-cli/brain/c00fdd55-e990-492f-85c5-26aa2b957158/.system_generated/logs/transcript.jsonl` | `11,547` bytes |
| `racer-3` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `637ccbc0-c85e-4dbc-a354-1c778c88bb20` | `~/.gemini/antigravity-cli/brain/637ccbc0-c85e-4dbc-a354-1c778c88bb20/.system_generated/logs/transcript.jsonl` | `11,713` bytes |
| `racer-4` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `d350de49-1588-43d1-9541-683169726617` | `~/.gemini/antigravity-cli/brain/d350de49-1588-43d1-9541-683169726617/.system_generated/logs/transcript.jsonl` | `11,657` bytes |
| `builder` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `6052b999-8173-433b-9934-289a9ce31fa6` | `~/.gemini/antigravity-cli/brain/6052b999-8173-433b-9934-289a9ce31fa6/.system_generated/logs/transcript.jsonl` | `70,300` bytes |
| `verifier` | worker | `gemini-4-neon-xhigh` | `KILLED` (`killed: true`) | `c473097f-a350-4ece-9d76-51e8d7472f02` | `~/.gemini/antigravity-cli/brain/c473097f-a350-4ece-9d76-51e8d7472f02/.system_generated/logs/transcript.jsonl` | `134,528` bytes |

### Process Tree, System Memory Readings & Post-Exit Subprocess Recycling (`571` Total WMI Samples @ 2s Interval)

- **Strictly Serial Single-Instance Headless Execution (`agy.exe --no-server`, never more than 1 active instance, `TotalVisibleMemory = 15,583.4 MB`):**
  - **Prep & Slot-3 Stagger Window Readings:** `3,339.1 MB` (`3.26 GB`) initial -> `3,279.5 MB` (`3.20 GB`) pre-stagger -> `3,585.2 MB` (`3.50 GB`) post-stagger -> `2,983.7 MB` (`2.91 GB >= 1.5 GB` gate) pre-launch.
  - **Segment 1 (`PID 40776`, Phases 1–3 completed through `v2` application & head-to-head re-benchmark):** `510` WMI samples (`1,504.4s`), `64` cumulative tree PIDs across single-core `python.exe -P -s -B` arena benchmarks, peak `agy` tree working set **`421.5 MB`**, minimum system free RAM **`1,507.6 MB`**, post-exit free RAM recovered **`2,942.6 MB -> 4,144.8 MB` (`4.05 GB`)**, `exit_code = 0`, `LingeringAfter3s = 0`.
  - **Segment 2 (`PID 19904`, `-r f4ac1fd6-7f9c-4871-b760-b6de41d51216`, Phase 3 Step 2 independent final gate verification & Phase 4 `swarm kill` of all 6 workers):** `61` WMI samples (`163.3s`), `6` cumulative tree PIDs, peak `agy` tree working set **`381.8 MB`**, minimum system free RAM **`4,334.8 MB`**, post-exit free RAM recovered **`4,515.7 MB -> 5,154.3 MB` (`5.03 GB`)**, `exit_code = 0`, `LingeringAfter3s = 0`.
  - **Forbidden Sidecar Audit:** **`0`** (`notebooklm-mcp`, `stitch_StitchMCP`, `xiaohongshu-mcp`, `cua-driver`, `colab-playground` = `0` spawned processes).
  - **Post-Exit Subprocess Recycling & Host Safety Audit:** `LingeringAfter3s = 0`, `ReclaimedResiduals = 0`, `UnreclaimedResiduals = 0`; zero pre-existing host windows, coordinator, or sibling tasks were touched.

---

## 5. Official Kit Local Grade, Bundle Redaction & Gate Validation Summary

- **Official Competition Kit & Sealed House Scorer (`program/scorer/main.ts`):** `u-anhtan7d123-fastest-run-length-decoder-in-python-3-046114c8-kit` (`bundle_sha256 = f27387140c6e384a5946aed3bde9137c61edb7893e418c9a7c97c66c392a4c61`, `scorer_sha256 = 79a9a1f6b243502341af3edbb09c787d59cc984f04dc9fd8f8bcb25c0fdbd0dc`, `makefun 0.1.0`) — official sealed scorer output: **`{"passed":1,"score":100,"tests_passed":6,"tests_total":6}`**.
- **Transcript Discovery & Privacy Redaction (`makefun bundle` & `makefun check`):**
  - **9 Native Antigravity Sessions Discovered & Verified (`16 passed, 0 failed`):** `1` `/swarm` coordinator (`f4ac1fd6`), `6` `/swarm` workers (`7fc7d177`, `c00fdd55`, `637ccbc0`, `d350de49`, `6052b999`, `c473097f`), `1` outer dispatched worker session (`6a071599`), and `1` pre-launch wrapper check (`0f37814e`), bundled with `mcp_servers: []` (`--mcp none`), `system_prompt: in-session`, and `instructions: collected` (`68.3%` reproduced authored lines, `82` authored lines in `main.py`, `2` distinct revision writes on `main.py`).
  - Built-in credential/path/username/email scrubbing plus explicit `--redact-file` personal-identifier scrubbing verified zero leaks across all tracked repository files and bundled transcripts (`0` failed checks).
