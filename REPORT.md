# Headless Swarm Bounty Report — `byte-golf-reverse-every-line-helium-b`

> [!IMPORTANT]
> **Cloud Outer-Layer Entry Packaging Note (`harness.size.count: compressed-all-files`)**
> - In `u-hazel-marten-61-8892-byte-golf-reverse-every-line-d1a742f9`, every file and filename committed to the submitted entry repository counts toward `size.compressed` (and any repository exceeding `1,048,576` B / `1 MiB` or containing binary/archive files is refused before grading).
> - **Deliverable Entry Commit (`HEAD~1` = `1b0d59b284c95a7b4c8b5321467c7518a525cd37`)** tracks **ONLY `LICENSE` (`28` B) and `main.ts` (`450` B)** (`478` B total -> **`size.compressed = 125.482` B**).
> - **Transfer Branch `HEAD` (`transfer-20261226-bytegolf`)** stages `REPORT.md` and `transcripts.tar.gz` alongside `LICENSE` and `main.ts` strictly for cloud outer-layer handoff (matching the 4-file transfer layout of prior `transfer-20261226-*` branches).
> - When creating the post-opening public entry repository (or source bundle) for `make.fun`, commit **ONLY `LICENSE` (`28` B) + `main.ts` (`450` B)** into the entry repository, keep `REPORT.md` and `transcripts.tar.gz` outside the entry repository, and pass `transcripts.tar.gz` externally via `--transcripts transcripts.tar.gz`.

---

## 1. Executive Summary & Official Gate Verification

- **Competition:** `u-hazel-marten-61-8892-byte-golf-reverse-every-line-d1a742f9` (*Byte Golf: reverse every line in Node 22*)
- **Window & Fee Gate:** `2026-12-24T19:06:19Z` – `2026-12-28T11:00:00Z` (`2026-12-28 19:00 CST`), verified `entryFeeUsd = null` (free entry, `status = open`, `acceptingSubmissions = true`, `$2.00` prize pool, 1st place winner, `0` external referral or growth tasks)
- **Official Kit Integrity:** `21 / 21` unpacked kit files SHA-256 verified (`bundle_sha256 = 03a9fbea6b892502a9e6c435583e9ed37d10ffa63d24578e2fb3bc621e7b6ab4`, `scorer_sha256 = 79a9a1f6b243502341af3edbb09c787d59cc984f04dc9fd8f8bcb25c0fdbd0dc`)
- **Harness & Ranking Contract:** `program/v1`, `node22` (Node.js `22.23.4`, `node /bot/main.ts`), `1` CPU, `1024 MB` RAM, `64` PIDs, no network, `cases: per-file` (`/input/<id>.in` -> `/output/<id>.out`), `compare.mode = "exact"`, dual-run byte-for-byte determinism, `size.count: compressed-all-files` (version `1`, lower `size.compressed` wins among `14 / 14` hidden-test passers)
- **Entry Deliverables (`2` files, `478` tracked bytes << `1,048,576` B `1 MiB` cap; zero archives in entry commit `1b0d59b284c95a7b4c8b5321467c7518a525cd37`):**
  - `LICENSE` (`28` B: `SPDX-License-Identifier: MIT`, SHA-256 `adcef9d88762da9951c56d4d7b61235fb458f9d2bbc4516538e5a1b4d214aed4`)
  - `main.ts` (`450` B, `6` authored lines, SHA-256 `a02dcc41901fcb4c2b556033d0906ff3cde824ffca72046bdc6af1a0615e59e0`)
- **Redacted Session Transcripts Bundle (staged on transfer branch for `--transcripts` upload):**
  - `transcripts.tar.gz` (`1,655,313` B, SHA-256 `24f17ad279ce4179ca99a938a4d94afd88ef11e881f19e7287177918db681f8f`, `13` archive members: `manifest.json`, strictly `9` task-owned Antigravity swarm sessions, `3` instruction context files; `3,374` home paths and `1,810` personal details stripped; `0` sensitive hits)

---

## 2. Official `makefun check` & `grade-local` Verification Evidence

### A. Official Offline `makefun check` (`ok = true`, `0` Failed)

Checked against deliverable commit `1b0d59b284c95a7b4c8b5321467c7518a525cd37` (`LICENSE` + `main.ts`) and `transcripts.tar.gz` (`MAKEFUN_OFFLINE=1`, `UV_THREADPOOL_SIZE=1`):

- **Summary:** `15 passed, 0 failed, 6 skipped, 5 checked at submission` (`ok = true`)
- `competition_open`: `pass` (within `2026-12-24T19:06:19.000Z` .. `2026-12-28T11:00:00.000Z`)
- `snapshot`: `pass` (`2` files, `478` bytes at `1b0d59b284c95a7b4c8b5321467c7518a525cd37`)
- `license_osi`: `pass` (`LICENSE` declares `SPDX-License-Identifier: MIT`, OSI-approved)
- `entrypoint`: `pass` (`main.ts` at root selects `node22`)
- `entry_source`: `pass` (`2 / 2` regular files are pure UTF-8 source text; zero binary, minified, generated, or lock files)
- `transcripts_present` & `transcripts_recorded`: `pass` (`9` recorded Antigravity sessions parsed)
- `thinking_wellformed`: `pass` (`9` sessions, `335` messages, timestamps ordered, `171` tool results matched)
- `thinking_in_window`: `pass` (all `149` timestamps inside competition window)
- `thinking_reproduces` & `thinking_own_work`: `pass` (`6 / 6` counted lines = `100.0%` authored, `0` pasted, `0` copied)
- `thinking_turns`: `pass` (`82` assistant turns with text or thinking, `>= 5` required)
- `thinking_revised`: `pass` (`main.ts` takes its final content from `3` write/edit messages, `>= 2` required)
- `transcripts_run_record`: `pass` (typed prompt, agent facts, in-session system prompt, `3` instruction files collected, `0` MCP servers used)
- `thinking_priced`: `pass` (non-blocking warning on `46 / 115` unpriced Helium usage rows; `ranked = true`, `prize_eligible = true`)

### B. Official `makefun grade-local --driver process --bundle` (`100 / 100`, `125.482` Compressed Bytes)

- **Status & Validity:** `status = "finished"`, `valid = true`, `invalid_reason = null`, `l1.reproduced = true`
- **Public Pack Score:** `score = 100`, `passed = 1`, `tests_passed = 5 / 5` (`ex1 = 20/20`, `ex2 = 20/20`, `p01 = 20/20`, `p02 = 20/20`, `p03 = 20/20`)
- **Official Published Size Model (`size.version = 1`):** `size.files = 2`, `size.bytes = 492`, **`size.compressed = "125.482"`** (`-3.619` compressed bytes smaller than `v1`'s `129.101` B)
- **Eligibility & Digest:** `ranked = true`, `prize_eligible = true`, `flags = []`, `result_sha256 = 9447b2f2885f634e9eaad57494ab0683f038647a4d1382cf85a4b587beb4ef9f`, `action_log_sha256 = 12f884c668efbbc358588f4ad5be6b305e62e18ba7d2be339d3d51997ccb0978`

---

## 3. Four-Route `Route=HELIUM` Arena (`C01..C04`) & Blind `Gemini Neon (XHigh)` Synthesis

Non-identity blind derangement key used for `verifier`: **`C01 = R2` (`racer-2`), `C02 = R4` (`racer-4`), `C03 = R1` (`racer-1`), `C04 = R3` (`racer-3`)**.

| Blind ID | Route & Isolated Worker (`gemini-helium-high`) | Raw `main.ts` | Official `size_compressed` (with 28B `LICENSE`) | `19/19` Exact | `p03` (`6s` cap) | `syn12` 1M lines (`7.6s` cap) | `syn13` 10MB lines (`10s` cap) | `syn14` 10MB 1-line (`10s` cap) | Peak RSS |
| :---: | --- | ---: | ---: | :---: | ---: | ---: | ---: | ---: | ---: |
| **`C04` (`v1`)** | `R3` (`racer-3`): Golfed ESM Regex `.replace` | `258` B | **`129.101` B** | `19 / 19` | `214.9 ms` | `469.9 ms` | `418.5 ms` | `479.9 ms` | `448.9 MB` |
| **`C03`** | `R1` (`racer-1`): Primer-Aligned ESM String Pipeline | `607` B | `133.073` B | `19 / 19` | `188.2 ms` | `349.0 ms` | `346.6 ms` | `481.5 ms` | `449.1 MB` |
| **`C01`** | `R2` (`racer-2`): Raw UTF-8 `Buffer` Byte Scanner | `892` B | `248.556` B | `19 / 19` | `125.9 ms` | `122.6 ms` | `177.4 ms` | `156.0 ms` | `76.5 MB` |
| **`C02`** | `R4` (`racer-4`): Flat `Uint16Array` Surrogate Scanner | `944` B | `250.528` B | `19 / 19` | `129.2 ms` | `165.1 ms` | `212.5 ms` | `185.1 ms` | `121.1 MB` |
| **Final `v2`** | **Multi-Turn Authored Stitch (`builder-v2` + `verifier-v2`)** | **`450` B** | **`125.482` B** (`-3.619` B vs `v1`) | **`19 / 19`** | **`189.0 ms`** | **`345.5 ms`** | **`442.7 ms`** | **`435.7 ms`** | **`447.4 MB`** |

### Key Correctness & Size-Model Invariants of Final `v2` (`main.ts`)

1. **Exact Code-Point & Line-Ending Semantics Across All 14 Hidden Test Profiles:**
   - Splits lines strictly on LF (`\n`, `0x0A`) after stripping at most one trailing EOF `\n` via `text.replace(/\n$/, "")`, preserving `\r`, `\v`, `\f`, `\0`, `U+0085`, `U+2028`, `U+2029`, leading/internal `U+FEFF` BOMs, spaces, tabs, `U+00A0`, and `U+3000` as ordinary characters.
   - Reverses whole Unicode code points (astral Plane 1+ emoji/scripts intact via UTF-16 string iterator `[...]` while reversing combining marks and ZWJ sequences code point by code point, without Unicode normalization) via whole-string double reversal:
     `text && [...text.replace(/\n$/, "")].reverse().join("").split("\n").reverse().join("\n") + "\n"`
   - On `0`-byte empty input (`text === ""`), `text && ...` evaluates to `""`, writing an exact `0`-byte `<id>.out` file with exit code `0`.
   - Verified `19 / 19` byte-for-byte exact and dual-run deterministic across all `5` official public cases and `14` synthetic hidden-profile cases (including `0`-byte empty input, `1,000,000` short lines in `345.5 ms` / `257.4 MB`, `10,000,000`-byte multi-line in `442.7 ms` / `387.2 MB`, and `10,000,000`-byte single line of `8.07M` mixed UTF-8 code points in `435.7 ms` / `447.4 MB` RSS — `< 6.4%` of wall caps and `< 44%` of the `1024 MB` memory cap).
2. **Primer-Predictable Size-Model Compression (`125.482` B):**
   - Uses predictable `'node:fs'` and `'node:path'` ESM imports, standard whole-word identifiers (`input`, `file`, `text`), `file.replace(/in$/, "out")`, and single-line `SPDX-License-Identifier: MIT` (`28` B), with zero child-process spawning and zero forbidden dynamic-loading tokens.

---

## 4. Swarm Provenance, Memory Telemetry & Subprocess Teardown

- **Swarm Sessions (`9` task-owned Antigravity sessions, `Route=HELIUM` Race Template B):**
  - `coordinator` (`gemini-4-carbon-high`): `b049c106-5886-487f-9658-eec47827b3c9`
  - `racer-1` (`gemini-helium-high`, `C03`): `b3b29eef-28a8-464f-b589-78feda184584` (`killed: true`)
  - `racer-2` (`gemini-helium-high`, `C01`): `0b7fdf0b-ce5b-47b2-9024-1b9b2ce1ea96` (`killed: true`)
  - `racer-3` (`gemini-helium-high`, `C04` / `v1`): `8c3739b4-49a8-42c0-8571-c017b56caf2a` (`killed: true`)
  - `racer-4` (`gemini-helium-high`, `C02`): `02646462-8ebc-46ed-b9eb-5fe92bbf0253` (`killed: true`)
  - `builder` (`gemini-helium-high`): `c68ef983-5915-4f40-9ee6-7098133a07a1` (`killed: true`)
  - `verifier` (`gemini-4-neon-xhigh`): `327dc714-6fe1-4f06-b848-30662304150a` (`killed: true`)
  - `builder-v2` (`gemini-helium-high`): `4171c4d9-f58f-4d52-9e47-192bf1970b30` (`killed: true`)
  - `verifier-v2` (`gemini-4-neon-xhigh`): `c3f9000c-d91d-4182-856a-78ba2400dfc6` (`killed: true`)
- **Process Tree & Memory Gate Audits:**
  - Original build segments (`RootPID=46096` & `RootPID=56772`): `exit_code = 0`, `pre_launch_free_mb = 4078.9 / 4303.6`, `min_during_run_free_mb = 2772.2 / 3761.4`, `peak_tree_working_set_mb = 989.5 / 729.7`, `post_exit_free_mb = 3951.5 / 4663.9`, `lingering_after_3s = 0`, `reclaimed = 0`, `unreclaimed_residuals = 0`, `forbidden_sidecars = []`.
  - Transfer completion session: memory gate verified at `3.93 GB` free / `15.22 GB` total (`> 2.20 GB`), single-core offline re-bundle and official check completed with `0` lingering processes and host sessions untouched.
