# Final Alignment Review · 2026-12-28 09:27 CST Update (Neon ALIGNMENT)

Independent single-session final alignment review of the four blind-KEEP candidates in `fenghu-163/makefun-entries`, updated for the **2026-12-28 09:27 CST coordinator directive**:
- All B-four entry fees (**$2.70 USDC**: WT $0.40 + Life $0.40 + KenKen $0.95 + TSP $0.95) are paid and **SOL gas is resolved** (platform does not pay gas; wallet funded for gas).
- **Direct submission flow**: Once a problem passes alignment review and official packaging checks (`bundle ok`, `check` 0 fail, `thinking_reproduces >= 30%`, clean privacy/provenance), the coordinator may submit B-four directly without further Martin confirmation.
- **Cutoffs & Resubmit Policy**: Final versions must be submitted by **12:00 CST** (hard deadline **13:00 CST**). Each paid fee covers up to **20 entries**, so faster exact-verified improvements may be resubmitted before the cutoff. For any `check` failure: **fix once; if still failing, stop/abandon that fix (no forcing)**.

> **RED LINE HELD**: Alignment review and read-only verification only. **NO** entry, **NO** fee payment, **NO** wallet action, **NO** bundle creation, **NO** submission, and **NO** modification of any candidate repository or native session file by this reviewer.

---

## Executive Verdict Summary

| Problem (Fee) | Blind-KEEP Ref (`fenghu-163/makefun-entries`) | Chosen Pin & Clean Tree | Personal Single-Core Verification | Official `check` (`thinking_reproduces`) | Alignment Verdict |
|---|---|---|---|---|---|
| **WeightedTile** ($0.40) | `transfer-20261227-weightedtile-blind1927@3d6bf3d4` | **W** `0fa8518432e7df51ffef8dc6964d4abc597c832e` (`LICENSE`, `main.py` blob `c7ffbb29`, 6,684 B) | **PASS**: `grade-local` 100/100 (`5196b0a3...`); 2/2 dev + 123/123 fresh A* oracle; anti-bloat PASS | **PASS**: `127/145 (87.5%)`, `main.py` 127 authored, 4 writes, 152 turns | **PASS — Package & Submit Directly** |
| **Exact TSP** ($0.95) | `transfer-20261227-tsp-blind2027@aad748aa` | **V2** `45df0aaee784ab8542f81ceca970091e01ba1212` (`LICENSE`, `main.py` blob `1399efcc`, `verify.py`, 16,571 B) | **PASS**: `grade-local` 100/100 (`d351133e...`); 2/2 dev + 71/71 fresh Held-Karp oracle; anti-bloat PASS | **PASS**: `165/404 (40.8%)`, `main.py` 164 authored, 3 writes, 135 turns | **PASS — Package & Submit Directly** |
| **KenKen Cage** ($0.95) | `transfer-20261227-kenken-blind2027@cd864880` | **B** `5dbb7e493063e9f7e5fa08bb61a157bfbe792e64` (`.gitattributes`, `LICENSE`, `build.py`, `domains.txt`, `main.py` blob `16838d12`, 723,228 B) | **PASS**: `grade-local` 100/100 (`d3458cfa...`); `build.py` byte-exact `domains.txt` SHA match; 59+59 validated; anti-bloat PASS | **PASS**: `202/267 (75.6%)`, `main.py` 173 authored, 8 writes, 145 turns | **PASS — Package & Submit Directly** |
| **Game of Life** ($0.40) | `transfer-20261227-gameoflife-blind2147@ee43561a` | **R** (`ultra/shortlist/main.py`, blob `1c95c404`, SHA-256 `d3d2f7d6`, 8,098 B; **no standalone commit**) | Code/oracle PASS (`100/100`, 182/182 oracle, anti-bloat PASS), **BUT PROVENANCE HARD FAIL** | **FAIL**: `108/403 (26.7%)` w/ `verify.py` (both 7-session & 6-session); `27/202 (13.3%)` w/o `verify.py` (< 30% required) | **REJECT R AS-IS** — **Executable Fix Ready Now**: submit verified frozen **B (`418984a9`)** immediately (`100/100`, `182/182` oracle, `126/392 = 32.1%` PASS); optionally attempt one clean rewrite before 12:00 CST (20-entry resubmit cap) |

**Key Takeaways for Coordinator**:
1. **3 of 4 blind-KEEP candidates PASS immediately for packaging & direct submission**: **WeightedTile W (`0fa85184`)**, **TSP V2 (`45df0aae`)**, and **KenKen Cage B (`5dbb7e49`)**. All three pass official `grade-local` (100/100, `valid=true`, `l1.reproduced=true`), personal independent oracles, anti-bloat review, clean tree check (0 `REPORT*` or `transcripts.tar.gz` files), and official `cli/makefun.mjs check` authorship (`87.5%`, `40.8%`, `75.6%`).
2. **Game of Life R (`ultra/shortlist/main.py`, blob `1c95c404`) MUST BE REJECTED as-is — AND Frozen B (`418984a9`) is 100% Personally Verified as the Immediate Executable Fix**:
   - **Why R fails**: In `gameoflife-ultra1814` (`rollout-2026-12-27T18-18-51`), R was written via Codex's `node_repl` `exec` wrapper (`eval(load('add'))`), which `cli/makefun.mjs` (level 231) does not credit as authored writes — dropping `main.py` authored lines from 45 to 27 (`108/403 = 26.7% < 30%` with `verify.py`, `27/202 = 13.3%` without `verify.py`, even if `blind2147` is omitted). Furthermore, **31 of 35 new lines of R already appeared in `ultra1814` tool outputs (`read`-tainted)**, so re-committing R verbatim onto `418984a9` while keeping `ultra1814` in the bundle will still fail `thinking_reproduces` (`cli/makefun.mjs:L150006`).
   - **Executable Fix Stage 1 (Immediate, Zero Risk — Verified Now)**: Package & submit **frozen Game of Life B (`gameoflife-astra-20261226/entry@418984a9338689f64f93752d1ae0a12ef27a5adf`, 17,341 B: `LICENSE`, `main.py`, `verify.py`)** right away. Personally verified at RAM 2,639 MiB: official `grade-local` **100/100** (`valid=true`, `l1.reproduced=true`, `dirty=false`, `result_sha256=74b43a435d21012bf928c0e945fecebd7e7a7d6cec0e8de8190e0ae7aae65150`), fresh cell-by-cell B3/S23 oracle **2/2 dev + 182/182 cases PASS**, official `check` **`thinking_reproduces = 126/392 = 32.1%` PASS** (`README.md` `.md` extension is excluded from `SOURCE_EXTENSIONS` at `cli/makefun.mjs:L131689`). This immediately secures the paid $0.40 Game of Life slot!
   - **Executable Fix Stage 2 (Optional 1st-Place Resubmit Before 12:00 CST — One-Shot Rule)**: Using the 20-entry resubmit allowance, a fresh session starting from `418984a9` (using **direct standard `apply_patch`/file-write tools — NEVER `node_repl` `exec` wrappers**, and **NEVER reading/printing `ultra/shortlist/main.py`**) may cleanly author a fresh torus-padding + 3-row-band optimization, pass `grade-local` + exact oracle + `check` (`0 fail`, `thinking_reproduces >= 30%`), and resubmit as entry #2 before 12:00 CST. **If `check` fails once, stop immediately and keep verified entry #1 (B `418984a9`).**
3. **SOL-Gas Status (Resolved)**: Official kit code (`cli/entry-fee.ts:L404033`) requests `fee_payer: "house"`, falling back to wallet-paid SOL when `house_payer.offered` is false. Per coordinator 09:27 CST update, platform does not pay gas here, entry fees are already paid, and the wallet now holds SOL for gas. (Note: future prize claims also support `--sol-from-prize` if ever needed.)

---

## 1. Candidate Fidelity, Official Local Reruns, & Independent Verification

All four remote blind-review heads in `fenghu-163/makefun-entries` were verified via `git ls-remote --heads`:
- `transfer-20261227-weightedtile-blind1927` = `3d6bf3d474c4da8bbdabdbd71fe70aeef1a6a332` (MATCH)
- `transfer-20261227-tsp-blind2027` = `aad748aa75187f0b1dfd82bac9d8563015197aab` (MATCH)
- `transfer-20261227-kenken-blind2027` = `cd8648803dd88e800545e85ab0db7bb74ace9ef2` (MATCH)
- `transfer-20261227-gameoflife-blind2147` = `ee43561a061d922435d0b1fcd8667923796a0aac` (MATCH)

All four official local kits (`kit.json` manifests: 15, 15, 17, 15 files; `cli/makefun.mjs` level 231, SHA-256 `b0e9847d25bc3468688dab722a896b111394a1b41986608e53505efe27d48d01`) passed 100% SHA-256 and byte-length verification.

### Personal Single-Core Official `grade-local` & Independent Oracle Reruns

Pinned to a single Windows logical CPU (`UV_THREADPOOL_SIZE=1`, `NODE_OPTIONS=--v8-pool-size=1`), scripts and scratch strictly inside `makefun-bounties/neon-final0907/` (zero `%TEMP%` usage). All heavy runs executed strictly above the `>= 1536 MiB` available RAM hard gate.

| Candidate | Repo / Commit Verified | Clean Tree Files (0 REPORT / 0 `.tar.gz`) | Official `grade-local` (`--driver process --json`) | `result_sha256` | Personal Independent Oracle Rerun |
|---|---|---|---|---|---|
| **WeightedTile W** | `weightedtile-ultra1814/line@0fa85184` | `LICENSE`, `main.py` (6,684 B; blob `c7ffbb29`, SHA-256 `497922dc...`) | **100/100** (`50+50`), `valid=true`, `l1.reproduced=true`, `dirty=false` | `5196b0a3d698b0425b47d310e49c85914b15b2482eff79aac5c9c606a44fb0c8` (matches blind1927) | `2/2` dev files (23/23 puzzles) byte-exact; **123/123** fresh plain-Manhattan A* cases PASS |
| **TSP V2** | `tsp-astra-20261226/entry@45df0aae` (matches `kt-freeze-final/tsp`) | `LICENSE`, `main.py` (blob `1399efcc`), `verify.py` (16,571 B) | **100/100** (`50+50`), `valid=true`, `l1.reproduced=true`, `dirty=false` | `d351133ec6c96ce0be2f55b93bda4f89c522b4305a63235c8e9f191b7dbd999c` | `2/2` dev files (10/10 graphs) byte-exact; **71/71** fresh Held-Karp/brute-force cases (`tour()` & `halfway()`, N=3..12 + N=16 max) PASS |
| **KenKen Cage B** | `kenkencage-build-20261227/entry@5dbb7e49` (matches `kt-freeze-final/kenkencage`) | `.gitattributes`, `LICENSE`, `build.py`, `domains.txt`, `main.py` (723,228 B; `main.py` blob `16838d12`) | **100/100** (`34+33+33`), `valid=true`, `l1.reproduced=true`, `dirty=false` | `d3458cfadc2346238ee8cfab9965ef34aaf7fcc711a3726435ccb79e8a8524e7` | `build.py` rebuilt `domains.txt` **byte-for-byte** (SHA-256 `4c7044a0...`, pure ASCII, 0 puzzles); `3/3` dev byte-exact; **59+59** dev + permuted/transposed puzzles validated PASS |
| **Game of Life R** *(REJECTED on provenance)* | Local scratch staging of `ultra/shortlist/main.py` (blob `1c95c404`, SHA-256 `d3d2f7d6`, 8,098 B) + B's `LICENSE`, `verify.py` | **No standalone clean commit exists** (only `ultra/shortlist/main.py` on transfer branch) | **100/100** (`50+50`), `valid=true`, `l1.reproduced=true`, `dirty=false` | `ecc89fbcdf37e63a726c893c7b02a4454573c0a995d01663d81232e06e57aaf0` | `2/2` dev byte-exact; **182/182** fresh cell-by-cell B3/S23 oracle cases PASS |
| **Game of Life B** *(VERIFIED FALLBACK FIX)* | `gameoflife-astra-20261226/entry@418984a9` | `LICENSE`, `main.py` (blob `59fb5bd7`), `verify.py` (17,341 B) | **100/100** (`50+50`), `valid=true`, `l1.reproduced=true`, `dirty=false` | `74b43a435d21012bf928c0e945fecebd7e7a7d6cec0e8de8190e0ae7aae65150` | `2/2` dev byte-exact; **182/182** fresh cell-by-cell B3/S23 oracle cases PASS |

**Drift / Packaging Traps to Avoid**:
- **WeightedTile**: `transfer-20261227-weightedtile-ultra1814@6335dab8` root `main.py` is **still old B** (`ca94d5e9`); W is `weightedtile-ultra1814/line@0fa85184` (matches `blind/W.py`). `weightedtile-build-20261227/entry` and `weightedtile-freeze3` also point to old B. Package **only** `0fa85184`.
- **KenKen Cage**: Do **not** confuse with `transfer-20261226-kenken-prerun` (different competition) or `kenken-ultra1814`'s anonymous label "B" (`columns`); blind-KEEP frozen B is `5dbb7e49` (labeled "F" in `kenken-ultra1814`, `main.py` blob `16838d12`).
- All local source repos were confirmed `dirty=False`.

---

## 2. Anti-Bloat & Anti-Overfit Sanity Audit

All four candidate `main.py` implementations, companion files (`LICENSE`, `verify.py`, `build.py`, `.gitattributes`, `domains.txt`), and diffs (`WeightedTile W vs B`, `GameOfLife R vs B`) were read in full:
- **WeightedTile W** (160 lines, 5,601 B; +56/-18 over B): Clean reversible 4×4 line-conflict bit matrices + exact minimum weighted line cover `cover()`. Zero hacks, zero overfit. **PASS**.
- **TSP V2** (308 lines, 10,547 B): General exact symmetric TSP (N=3/4, tree/additive metrics, cut tolls, vertex pricing, Prim bitmask MST bound, twin symmetry breaking, exact Held-Karp fallback `halfway()` with sentinel `16_000_001`). Zero hacks. **PASS**.
- **KenKen Cage B** (184 lines `main.py`, 32 lines `build.py`, 712,833 B `domains.txt`; total 723,228 B <= 1,048,576 B cap): Exact-cover bitmask solver + deterministic pure-ASCII arithmetic tuple index containing zero puzzle data. Passed official `entry_source`. **PASS**.
- **Game of Life R / B**: Both R (233 lines, +14 net over B) and B (219 lines, 7,584 B) are clean, general bit-parallel B3/S23 + 3-row torus + sparse light-cone island solvers with zero hacks. **PASS** on code quality (R rejected strictly on `thinking_reproduces` provenance below).

---

## 3. Privacy Review (Shipping Code, Git Metadata, Auto-Collected Host Files, & Verbatim Sessions)

### A. Shipping Code & Git Commits — **PASS (CLEAN)**
- **0 privacy/secret hits** across all shipping files (`main.py`, `LICENSE`, `verify.py`, `build.py`, `domains.txt`, `.gitattributes`).
- All candidate git commit authors/emails use generic non-personal placeholders (`Solver <solver@users.noreply.github.com>`, `TSP Builder <tsp-builder@users.noreply.github.com>`, `KenKen build <build@localhost>`, `Life Sprint <life-sprint@example.invalid>`).

### B. Verbatim Sessions & Auto-Collected Host Context — **STRICT HYGIENE REQUIRED AT BUNDLE TIME**
Audited all 43 candidate Codex `.jsonl` sessions under `$CODEX_HOME/sessions/` plus `$CODEX_HOME/AGENTS.md` and `$CODEX_HOME/config.toml` (auto-collected by `bundle` under `context/user/codex/`):
1. **Hard Secrets / Credentials / Wallet Keys**: **0 real leaks** across all 43 sessions (all `wallet.json`/`~/.makefun/credentials` hits are `RULES.txt` docs; all email hits at `rollout-2026-12-27T18-18-37:L85,L498,L503` and `20-30-22:L50,L564` are dummy `bounty@local.invalid`; all Solana Base58 addresses are official public bounty escrow/vault/program addresses; all 11-digit hits are hex digests or checksum `15006063682`).
2. **Exact Privacy Flags to Handle via Official `--redact` / Explicit `--session` List**:
   - **P1 (`$CODEX_HOME/AGENTS.md:L1-L6` & `L8` of every session)**: Auto-collected as `context/user/codex/AGENTS.md` (1,570 B) and embedded in `L8` of every session; contains OS username (auto-redacted by `bundle`) and 4 paragraphs of personal collaboration-preference prose (remains visible; note `cli/makefun.mjs:L142743` rejects instruction files if `--redact` masks >75%). Ensure Martin is aware/consents to `AGENTS.md` disclosure.
   - **P2 (`$CODEX_HOME/config.toml:L1-L191`)**: Auto-collected as `context/user/codex/config.toml` (8,558 B raw -> 7,768 B redacted); contains `L2` local proxy URL (`127.0.0.1:2455`), `L27,L31,L43-44,L51,L97-165` OS home paths & Orca account UUID, `L53` named pipe UUID, `L169-178` local project paths. Built-in redactor masks 12 `setting` values + `home-path` + `username`; inspect dry-run redacted `config.toml` privately before upload.
   - **P3 (`L5` skill roots & `L18-L19` worker briefs)**: `L5` names local skill roots/skills; `L18-L19` across sessions mention `Martin` (323 hits), `fenghu-163` (588 hits), and in all 4 `ultra1814` sessions (`18-18-23`, `18-17-23`, `18-18-37`, `18-18-51` at `L18-L19`) mention `Fuhua`. Pass official `--redact` / `--redact-file` (outside repo) for any personal terms Martin wants masked; never hand-edit `.jsonl` files.
   - **P4 (CRITICAL — Never Auto-Discover)**: `<USER_HOME>/.codex/sessions/` contains unrelated personal chats. **Always pass `--no-discover` + explicit `--session <file>...`** and verify `dry.sessions` contains zero unrelated files. **Exclude `prov-locator1`** (`2026/12/27/rollout-2026-12-27T05-49-25-01a2b454-7b15-7e91-ab07-6869426ffe85.jsonl`, `L108-L284` inspects unrelated repos `gemlatch` and `muse-orca-bridge`).

---

## 4. Provenance Readiness & Official CLI Results

Personally ran official `node cli/makefun.mjs bundle --no-discover --dry-run --json` and `node cli/makefun.mjs check --transcripts` (kit level 231) across all four entries:

| Check | WeightedTile W (9 sess) | TSP V2 (7 sess) | KenKen Cage B (7 sess) | Game of Life R (7 / 6 sess) | Game of Life B Fallback (`418984a9`, 7 / 5 sess) |
|---|---:|---:|---:|---:|---:|
| `bundle --dry-run` `system_prompt` | `in-session` | `in-session` | `in-session` | `in-session` | `in-session` |
| `bundle --dry-run` `instructions` | `collected` (2) | `collected` (2) | `collected` (2) | `collected` (2) | `collected` (2) |
| `bundle --dry-run` `mcp_servers` / `parents_missing` | `[]` / `0` | `[]` / `0` | `[]` / `0` | `[]` / `0` | `[]` / `0` |
| `bundle --dry-run` `run.missing` | `prompt` only | `prompt` only | `prompt` only | `prompt` only | `prompt` only |
| `check` `thinking_in_window` | **PASS** (2,302 ts) | **PASS** (1,835 ts) | **PASS** (1,716 ts) | **PASS** (1,820 ts) | **PASS** |
| `check` `thinking_reproduces` (>=30%) | **PASS** `127/145 (87.5%)` | **PASS** `165/404 (40.8%)` | **PASS** `202/267 (75.6%)` | **FAIL** `108/403 (26.7%)` w/ `verify.py`; `27/202 (13.3%)` w/o | **PASS** `126/392 (32.1%)` |
| `check` `thinking_turns` (>=5) | **PASS** (152) | **PASS** (135) | **PASS** (145) | **PASS** (154) | **PASS** (154 / 24) |
| `check` `thinking_revised` (>=2) | **PASS** (4 msgs) | **PASS** (3 msgs) | **PASS** (8 msgs) | **PASS** (2 msgs) | **PASS** (2 msgs) |
| `check` `thinking_own_work` | **PASS** (127/145) | **PASS** (165/404) | **PASS** (202/267) | **PASS** (108/403) | **PASS** (126/392) |

- **No GPG, no manual deletion, no hand-packed bare rollouts**: always generate `.tar.gz` exclusively with `node cli/makefun.mjs bundle` directly from verbatim `.jsonl` files, keeping `transcripts.tar.gz` **outside** the entry git repository.
- **`--prompt-origin other`**: Valid per `cli/makefun.mjs:L143832` when Martin's verbatim words came from an external channel (not a carryable local agent session). Store Martin's exact verbatim original prompt in a private UTF-8 file outside all git repos and pass `--prompt-origin other --prompt-file <file> --prompt-via "<truthful one-line origin>"`.
- Exact per-entry verbatim session file paths (relative to `$CODEX_HOME/sessions/`) and SHA-256 digests are pinned in [evidence/session-manifests.json](evidence/session-manifests.json) (WT W: 9 files; TSP V2: 7 files; KenKen B: 7 files; Game of Life B: 5 pre-ultra or all 7 files).

---

## 5. Exact Per-Problem Packaging Steps (For Coordinator Direct Execution Before 12:00 CST)

Exact `slug`, `opensAt`, `homepage`, `topics`, and badge URLs are pinned in [evidence/packaging-metadata.json](evidence/packaging-metadata.json). For every entry:
- **Never** submit `fenghu-163/makefun-entries`. Create a fresh public GitHub entry repo **after `opensAt`** under Martin's linked GitHub login (or add `.makefun/owner.json` if unlinked).
- **Never** commit `REPORT*.md`, audit/review files, or `transcripts.tar.gz` into the entry repo.
- Run heavy `bundle` / `check` / `grade-local` **serially, single-core, RAM >= 1,536 MiB**, with `TEMP`/`TMP` inside a project-local scratch folder outside the entry repo.

### 1. WeightedTile W (`u-zbgdsb-weighted-sliding-tile-blitz-least-cost-exact-0a9dcd2b`) — **PASS**
1. Push clean commit `weightedtile-ultra1814/line@0fa8518432e7df51ffef8dc6964d4abc597c832e` (`LICENSE`, `main.py` blob `c7ffbb29`) to fresh public GitHub repo + commit root `README.md` from `five-runbook-20261227/weightedtile-requirements.json` (`how_to_submit.readme_template`, 3 live badges). Set About homepage + topic `makefun`.
2. Run `node cli/makefun.mjs bundle --repo <entryRepo> --no-discover --prompt-origin other --prompt-file <privatePrompt> --prompt-via "<origin>" --session <9 WT files> [--redact ...] --dry-run --json` -> confirm `run.missing == []`, `manifest.run` present, 0 unrelated sessions; then run with `--out <privateOut.tar.gz>`.
3. Run `check --kit . --repo <entryRepo> --transcripts <privateOut.tar.gz> --json` (require **0 fail**, `thinking_reproduces >= 30%`, `repo_readme` PASS) and `grade-local --kit . --bot <entryRepo> --commit <finalSha> --driver process --bundle <privateOut.tar.gz> --json` (require 100/100, `valid=true`, `l1.reproduced=true`).
4. Submit and record `submission_id` + receipt.

### 2. Game of Life (`u-zbgdsb-game-of-life-sprint-fastest-sparse-and-dense-0965d356`) — **REJECT R -> EXECUTE FIX (B `418984a9` NOW, OPTIONAL ONE-SHOT RESUBMIT BEFORE 12:00 CST)**
1. **Immediate Entry #1 (Verified Safe)**: Push `gameoflife-astra-20261226/entry@418984a9338689f64f93752d1ae0a12ef27a5adf` (`LICENSE`, `main.py` blob `59fb5bd7`, `verify.py` blob `ab41bc23`) + bounty `README.md` (`.md` does not dilute `126/392 = 32.1%`) to fresh public GitHub repo; set About homepage + topic `makefun`.
2. Bundle verbatim sessions (`preRun`..`plan2`, optionally + `ultra1814` + `blind2147`; both give `126/392 = 32.1%` PASS) with `--no-discover --prompt-origin other --prompt-file <privatePrompt> --prompt-via "<origin>"` -> verify `check` 0 fail + `grade-local` 100/100 -> submit entry #1.
3. **Optional Resubmit #2 before 12:00 CST (One-Shot Rule)**: Only if chasing R's ~9.96% speedup under the 20-entry cap, spawn one clean builder from `418984a9` using **direct standard `apply_patch` / file-write tools (never `node_repl` `exec`, never reading `ultra/shortlist/main.py`)** to cleanly write torus-padding + 3-row-band improvements; verify `grade-local` + exact oracle + `check` (`0 fail`, `>= 30%`). If `check` fails once -> stop and keep valid entry #1 (B `418984a9`).

### 3. KenKen Cage B (`u-bryanphan-kenken-cage-blitz-fastest-arithmetic-grid-b0c50530`) — **PASS**
1. Push clean commit `kenkencage-build-20261227/entry@5dbb7e493063e9f7e5fa08bb61a157bfbe792e64` (`.gitattributes`, `LICENSE`, `build.py`, `domains.txt` SHA `4c7044a0...`, `main.py` blob `16838d12`) + bounty `README.md` to fresh public GitHub repo; set About homepage + topic `makefun`.
2. Bundle exact 7 KenKen verbatim sessions with `--no-discover --prompt-origin other --prompt-file <privatePrompt> --prompt-via "<origin>"` -> verify `check` 0 fail (`entry_source` PASS, `thinking_reproduces >= 30%`, `repo_readme` PASS) + `grade-local` 100/100 (3/3) -> submit.

### 4. Exact TSP V2 (`u-bryanphan-exact-tsp-tour-blitz-fastest-shortest-f734cedb`) — **PASS**
1. Push clean commit `tsp-astra-20261226/entry@45df0aaee784ab8542f81ceca970091e01ba1212` (`LICENSE`, `main.py` blob `1399efcc`, `verify.py` blob `01a4630d`) + bounty `README.md` to fresh public GitHub repo; set About homepage + topic `makefun`.
2. Bundle exact 7 TSP verbatim sessions with `--no-discover --prompt-origin other --prompt-file <privatePrompt> --prompt-via "<origin>"` -> verify `check` 0 fail (`thinking_reproduces >= 30%`, `repo_readme` PASS) + `grade-local` 100/100 (2/2) -> submit.

---

## 6. Memory Hard Gate Log

| Phase | Available RAM (MiB) | Gate (`>= 1536` heavy, `1024-1536` light, `< 1024` wait) |
|---|---:|---|
| Wave 1 (initial + fidelity + `grade-local` 4x + oracles 4x) | 2,503.5 -> 1,945.0 -> 1,928.4–1,871.5 | PASS (single-core) |
| Wave 1 first provenance attempt | 1,386.9 | **BLOCKED (gate enforced)** |
| Wave 1 `bundle --dry-run` + `check` 4x + minimal R + B `check` | 1,783.7–1,842.6 -> 1,638.2 | PASS (single-core) |
| Wave 1 optional B `grade-local` | 937.1 | **SKIPPED (gate enforced; < 1,024 MiB)** |
| Wave 2 (09:27 update: GoL B `grade-local` + 182-case oracle + R 6-session check + metadata) | 2,351.0 -> 2,639.4 -> 2,657.9 -> 2,655.5 | PASS (single-core) |
