# Final Alignment Review · 2026-12-28 09:07 CST (Neon ALIGNMENT)

Independent single-session final alignment review of the four blind-KEEP candidates in `fenghu-163/makefun-entries` ahead of the **2026-12-28 12:00 CST polish cutoff** and **13:00 CST entry deadline** (fees: WT $0.40 + Life $0.40 + KenKen $0.95 + TSP $0.95 = **$2.70 USDC**).

> **RED LINE HELD**: Review and read-only packaging verification only. **NO** entry, **NO** fee payment, **NO** wallet action, **NO** bundle creation, **NO** submission, and **NO** modification of any candidate repository or native session file. Martin's final confirmation remains pending.

---

## Executive Verdict Summary

| Problem | Blind-KEEP Ref (`fenghu-163/makefun-entries`) | Exact Candidate Pin | Code / Oracle / Anti-Bloat | Official `check` Authorship (`thinking_reproduces`) | Packaging Alignment Verdict |
|---|---|---|---|---|---|
| **WeightedTile** ($0.40) | `transfer-20261227-weightedtile-blind1927@3d6bf3d4` | **W** (`0fa8518432e7df51ffef8dc6964d4abc597c832e`, `main.py` blob `c7ffbb29`, 6,684 B) | **PASS** (100/100, 123+23 oracle) | **PASS** (`127/145 = 87.5%`, 4 writes, 152 turns) | **PASS (Candidate Approved)** — pending shared packaging/prompt/Martin gates |
| **Exact TSP** ($0.95) | `transfer-20261227-tsp-blind2027@aad748aa` | **V2** (`45df0aaee784ab8542f81ceca970091e01ba1212`, `main.py` blob `1399efcc`, 16,571 B) | **PASS** (100/100, 71+10 oracle) | **PASS** (`165/404 = 40.8%`, 3 writes, 135 turns) | **PASS (Candidate Approved)** — pending shared packaging/prompt/Martin gates |
| **KenKen Cage** ($0.95) | `transfer-20261227-kenken-blind2027@cd864880` | **B** (`5dbb7e493063e9f7e5fa08bb61a157bfbe792e64`, `main.py` blob `16838d12`, 723,228 B) | **PASS** (100/100, `build.py` SHA match + 118 oracle) | **PASS** (`202/267 = 75.6%`, 8 writes, 145 turns) | **PASS (Candidate Approved)** — pending shared packaging/prompt/Martin gates |
| **Game of Life** ($0.40) | `transfer-20261227-gameoflife-blind2147@ee43561a` | **R** (`ultra/shortlist/main.py`, blob `1c95c404`, SHA-256 `d3d2f7d6`, 8,098 B) | **PASS** (100/100, 182+2 oracle) | **FAIL** (`108/403 = 26.7%` w/ `verify.py`; `27/202 = 13.3%` w/o `verify.py`, < 30% required) | **REJECT R AS-IS** — hard server rejection on `thinking_reproduces` + no clean entry commit. **Executable Fix A (Recommended)**: fall back to frozen **B** (`418984a9`, verified `126/392 = 32.1%` PASS). |

**Bottom line for Martin**:
1. **3 of 4 blind-KEEP candidates PASS** engineering, fidelity, anti-bloat, and official local `check` authorship (`WeightedTile W`, `TSP V2`, `KenKen Cage B`).
2. **1 of 4 (`Game of Life R`) MUST BE REJECTED for submission as-is**: although R's algorithm is clean and passes 100/100 + 182/182 oracle checks, the official kit (`cli/makefun.mjs` level 231) **hard-fails `thinking_reproduces` at `26.7%` (with `verify.py`) / `13.3%` (without `verify.py`)** because `gameoflife-ultra1814` wrote R via Codex's `node_repl` `exec` wrapper (`eval(load('add'))`), which the kit parser does not credit as authored file writes. Falling back to frozen **Game of Life B (`418984a9`)** immediately restores **PASS (`126/392 = 32.1%`)**.
3. **0 of 4 are packaged or payable yet**: every entry still requires (a) Martin's verbatim original prompt (`--prompt-file`) + verified `--prompt-origin` / `--prompt-via`, (b) dedicated public GitHub entry repository created after `opensAt` with the bounty's `README.md` (3 live badges), About homepage, and `makefun` topic, (c) privacy consent/redaction review on the automatically collected host files (`AGENTS.md`, `config.toml`) and verbatim sessions, and (d) Martin's final per-problem payment & submission confirmation.
4. **Wallet `SOL = 0` Gas Finding**: Official kit (`cli/entry-fee.ts` L404033) and `make.fun/skill.md` confirm **USDC-only (`SOL = 0`) entry fee payment IS supported when the live server enables `house_payer.offered = true` with sufficient `left_today`**, because `makefun fee pay` automatically requests `fee_payer: "house"` and all four bounties pay creator share to make.fun balance (no creator ATA rent). However, if `house_payer.offered` is `false` or daily quota is exhausted at payment time, the server falls back to `fee_payer_kind: "wallet"` and **requires SOL gas** (or paying via `--from-winnings`). Main session must run read-only `node cli/makefun.mjs fee show <slug> --json` first to verify live `house_payer.offered` and `left_today >= 4` before attempting any payment.

---

## 1. Candidate Fidelity, Official Local Reruns, & Independent Verification

All four remote blind-review heads in `fenghu-163/makefun-entries` were verified via `git ls-remote --heads`:
- `transfer-20261227-weightedtile-blind1927` = `3d6bf3d474c4da8bbdabdbd71fe70aeef1a6a332` (MATCH)
- `transfer-20261227-tsp-blind2027` = `aad748aa75187f0b1dfd82bac9d8563015197aab` (MATCH)
- `transfer-20261227-kenken-blind2027` = `cd8648803dd88e800545e85ab0db7bb74ace9ef2` (MATCH)
- `transfer-20261227-gameoflife-blind2147` = `ee43561a061d922435d0b1fcd8667923796a0aac` (MATCH)

All four official local kits (`kit.json` manifests: 15, 15, 17, 15 files respectively; `cli/makefun.mjs` level 231, SHA-256 `b0e9847d25bc3468688dab722a896b111394a1b41986608e53505efe27d48d01`) passed 100% SHA-256 and byte-length verification.

### Personal Single-Core Official `grade-local` & Independent Oracle Reruns

Pinned to a single Windows logical CPU (`UV_THREADPOOL_SIZE=1`, `NODE_OPTIONS=--v8-pool-size=1`), scripts and scratch strictly inside `makefun-bounties/neon-final0907/` (zero `%TEMP%` usage). All heavy runs passed the `>= 1536 MiB` available RAM hard gate (1,966 -> 1,873 MiB during `grade-local` + oracles; 1,843 -> 1,769 MiB during `bundle --dry-run` + `check`).

| Candidate | Repo / Commit Verified | Official `grade-local` (`--driver process --json`) | `result_sha256` | Personal Independent Oracle Rerun |
|---|---|---|---|---|
| **WeightedTile W** | `weightedtile-ultra1814/line@0fa85184` (`LICENSE` 1,083 B + `main.py` 5,601 B, blob `c7ffbb29`, SHA-256 `497922dc...`) | **100/100** (`50+50`), `valid=true`, `l1.reproduced=true`, `dirty=false` | `5196b0a3d698b0425b47d310e49c85914b15b2482eff79aac5c9c606a44fb0c8` (exact match to blind1927) | `2/2` dev files (23/23 puzzles) byte-exact; **123/123** fresh plain-Manhattan A* cases (80× 3×3 incl. solved/unsolvable/$10^{18}$ weights, 40× 4×4 walks + unsolvable swaps, 3× reversed-row 4×4 line conflicts) PASS |
| **TSP V2** | `tsp-astra-20261226/entry@45df0aae` (matches `kt-freeze-final/tsp`; `LICENSE` 1,080 B + `main.py` 10,547 B blob `1399efcc` + `verify.py` 4,944 B) | **100/100** (`50+50`), `valid=true`, `l1.reproduced=true`, `dirty=false` | `d351133ec6c96ce0be2f55b93bda4f89c522b4305a63235c8e9f191b7dbd999c` | `2/2` dev files (10/10 graphs) byte-exact; **71/71** fresh Held-Karp/brute-force cases (`tour()` and `halfway()` across N=3..12 rand/euclid/tree/additive/twins/zero-max/clusters + N=16 max 16,000,000) PASS |
| **KenKen Cage B** | `kenkencage-build-20261227/entry@5dbb7e49` (matches `kt-freeze-final/kenkencage`; `.gitattributes` 19 B + `LICENSE` 1,094 B + `build.py` 1,340 B + `domains.txt` 712,833 B + `main.py` 7,942 B blob `16838d12`) | **100/100** (`34+33+33`), `valid=true`, `l1.reproduced=true`, `dirty=false` | `d3458cfadc2346238ee8cfab9965ef34aaf7fcc711a3726435ccb79e8a8524e7` | Re-ran `build.py` in scratch: `domains.txt` reproduced **byte-for-byte** (SHA-256 `4c7044a0f68332e67a33d48cd3afaeddaa306539dd595638182ebb6744beeb87`, pure printable ASCII, zero puzzles); `3/3` dev files byte-exact; **59/59** dev + **59/59** randomly row/col-permuted, transposed, cage-shuffled puzzles passed independent constraint validator |
| **Game of Life R** | Local scratch staging of `ultra/shortlist/main.py` (blob `1c95c404`, SHA-256 `d3d2f7d6...`, 8,098 B) + B's `LICENSE` + `verify.py` | **100/100** (`50+50`), `valid=true`, `l1.reproduced=true`, `dirty=false` | `ecc89fbcdf37e63a726c893c7b02a4454573c0a995d01663d81232e06e57aaf0` | `2/2` dev files byte-exact; **182/182** fresh cell-by-cell B3/S23 oracle cases (150× random 3-row torus `band()`, 24× adversarial border-invalidation `band()`, 6× `evolve()` + `g>1500` cycle skip, 2× 512×512 sparse wrap=0/1 seam crossing) PASS |

**Drift / Packaging Traps Flagged**:
- **WeightedTile**: `transfer-20261227-weightedtile-ultra1814@6335dab8` root `main.py` is **still old B** (`ca94d5e9`); W is at `weightedtile-ultra1814/line@0fa85184` (identical to `blind/W.py`). `weightedtile-build-20261227/entry` and `weightedtile-freeze3` also still point to old B. Package **only** from `0fa85184`.
- **KenKen Cage**: Do **not** confuse with `transfer-20261226-kenken-prerun` (different competition) or `kenken-ultra1814`'s anonymous label "B" (`columns`); the blind-KEEP frozen B is `5dbb7e49` (labeled "F" in `kenken-ultra1814`, `main.py` blob `16838d12`).
- **Game of Life**: R (`ultra/shortlist/main.py`, blob `1c95c404`) has **no standalone clean entry commit yet**; `gameoflife-astra-20261226/entry` is still frozen B (`418984a9`).
- All four local source repos were confirmed `dirty=False` after review. Note that local `grade-local --driver process` ran on Windows Python 3.13 / Node 24 without container isolation and without transcripts (`prize_eligible=false` due to `no_transcripts`, `cost_unpriced`), and does not predict hidden-test rank.

---

## 2. Anti-Bloat & Anti-Overfit Code Sanity Audit

All four `main.py` files and companion files (`LICENSE`, `verify.py`, `build.py`, `.gitattributes`, `domains.txt`) were read in full, along with unified diffs (`WeightedTile W vs B` and `GameOfLife R vs B`):
- **WeightedTile W** (160 lines, 5,601 B; +56/-18 lines over B): Pure general weighted sliding-puzzle solver (`k in {3, 4}`). Adds reversible 4×4 line-conflict bit matrices and exact minimum weighted line cover (`cover()`). No case-dispatch, no precomputed answers, no duplicate solver, no hacks. **PASS**.
- **TSP V2** (308 lines, 10,547 B): Pure general exact symmetric TSP solver (exact `N=3,4`, tree-metric & additive-distance checks, cut separation `separate()`, vertex pricing, Prim bitmask MST bound, twin symmetry breaking, node-capped branch-and-bound with exact meet-in-the-middle Held-Karp fallback `halfway()` using sentinel `16_000_001 > 16 * 1_000_000`). No hacks, no overfit. **PASS**.
- **KenKen Cage B** (184 lines `main.py`, 32 lines `build.py`, 712,833 B `domains.txt`, total tree 723,228 B — 325,348 B below the 1,048,576 B cap): Pure exact-cover bitmask solver + deterministic precomputed arithmetic tuple index for `N=3..8, M=2..5` containing zero puzzle data. Verified as UTF-8 source text by official `entry_source` check. No hacks, no overfit. **PASS**.
- **Game of Life R** (233 lines, 8,098 B; +14 net lines over B): Pure general B3/S23 bit-parallel torus row-padding in `evolve()`, mathematically verified guarded partial-column border reuse in `band()`, and light-cone island batching in `sparse()`. No patch-stacking, no hacks, no overfit. **PASS (code quality only; rejected on provenance below)**.

---

## 3. Privacy Review (Shipping Code, Git Metadata, Host Context, & Verbatim Sessions)

### A. Shipping Code & Git Commits — **PASS (CLEAN)**
- **0 privacy or secret hits** across all 13 shipping files (`main.py`, `LICENSE`, `verify.py`, `build.py`, `domains.txt`, `.gitattributes` across all four candidates).
- All git commit authors/emails in the candidate repositories are generic placeholders (`Solver <solver@users.noreply.github.com>`, `TSP Builder <tsp-builder@users.noreply.github.com>`, `KenKen build <build@localhost>`, `Life Sprint <life-sprint@example.invalid>`). No real personal name, real email, wallet key, or local path appears in any shipping source file or git commit metadata.

### B. Verbatim Sessions & Auto-Collected Host Files — **CONDITIONAL / ACTION REQUIRED BEFORE BUNDLING**
Scanned all 43 candidate-related Codex session `.jsonl` files under `$CODEX_HOME/sessions/` plus `$CODEX_HOME/AGENTS.md` and `$CODEX_HOME/config.toml` (which `node cli/makefun.mjs bundle` **automatically attaches** under `context/user/codex/`):

1. **Hard Secrets / Credentials / Wallet Keys**: **0 real leaks found** across all 43 sessions and code files.
   - All `wallet.json` / `~/.makefun/credentials` matches are generic kit documentation excerpts from `RULES.txt`.
   - All email matches in session logs (`rollout-2026-12-27T18-18-37-...jsonl:L85,L498,L503`; `rollout-2026-12-27T20-30-22-...jsonl:L50,L564`) are dummy `bounty@local.invalid` git config values.
   - All Solana Base58 addresses found in sessions are public on-chain bounty escrow/vault/mint/sponsor/regrader/program addresses from official kit files (`competition.yaml` / `RULES.txt`).
   - All 11-digit number matches are SHA-256 hex substrings or the Game of Life dev checksum `15006063682`.
2. **Personal Info / Host Details Flagged (Exact File & Line Locations)**:
   - **FLAG P1 (HIGH — Auto-uploaded personal `AGENTS.md`)**:
     - `$CODEX_HOME/AGENTS.md:L1-L6` (1,570 B) — automatically collected by `bundle` as `context/user/codex/AGENTS.md` **AND** embedded verbatim in **Line 8 (`L8`) of every single Codex session `.jsonl`**.
     - Contains Martin's OS username and 4 paragraphs of personal Chinese collaboration-preference notes (skill level, personal working habits, emotional responses). While `makefun bundle` auto-redacts the OS username (`username` rule), the 4 paragraphs of personal behavioral profile stay visible in plaintext. Note that `cli/makefun.mjs` L142743 rejects an instruction file if `--redact` masks >75% of it. **Martin must explicitly approve disclosing this `AGENTS.md` text before bundling.**
   - **FLAG P2 (HIGH — Auto-uploaded `config.toml`)**:
     - `$CODEX_HOME/config.toml:L1-L191` (8,558 B; 7,768 B after built-in redaction) — automatically collected by `bundle` as `context/user/codex/config.toml`.
     - Contains `L2` local proxy URL (`http://127.0.0.1:2455/backend-api/codex`), `L27,L31,L43-L44,L51,L97-L165` OS username & Orca account UUID paths, `L53` named pipe UUID, and `L169-L178` local project directory paths (`.orca/bots/bot`, `.orca/bots/bot-8`, `Documents/Codex/2026-12-15/...`). Built-in redactor masks `setting` (12 hits), `home-path`, and `username`, but main session must inspect the dry-run redacted `config.toml` output privately before uploading.
   - **FLAG P3 (MEDIUM — Names & Internal Coordination Details in Session Briefs)**:
     - **Every candidate session (`L5`)**: `<skills_instructions>` embeds OS home path, Orca account UUID, and personal skill names (`novel-daily`, `orca-bot-desk`, `autoglm-browser-agent`, `ef-*`).
     - **Every candidate session (`L18-L19` and later mentions)**: Orca worker brief names `Martin` (323 hits across 43 sessions) and `fenghu-163` (588 hits).
     - **All 4 `ultra1814` sessions (`L18-L19`)**: Worker brief explicitly says `"Martin 2026-12-27 18:14 order (via Fuhua, verbatim intent): GPT ALL-OUT, tomorrow another reset card..."`, naming both `Martin` and `Fuhua`:
       - `2026/12/27/rollout-2026-12-27T18-18-23-01a2b702-2fbb-7263-9ba3-34212edb486f.jsonl:L18-L19` (WT)
       - `2026/12/27/rollout-2026-12-27T18-17-23-01a2b701-42ad-72e0-bb52-54c89068199e.jsonl:L18-L19` (TSP)
       - `2026/12/27/rollout-2026-12-27T18-18-37-01a2b702-643b-7f11-844d-9f250194443f.jsonl:L18-L19` (KenKen)
       - `2026/12/27/rollout-2026-12-27T18-18-51-01a2b702-9e01-7d00-a08b-95b5916cb8ac.jsonl:L18-L19` (Life)
     - **Action**: Use official `bundle --redact` (or `--redact-file` outside repo) for personal names (`Martin`, `Fuhua`) and Orca account UUID if Martin wants them masked; never hand-edit session JSONL files.
   - **FLAG P4 (CRITICAL — Unrelated Personal Chats & Other-Project Sessions MUST BE EXCLUDED)**:
     - `<USER_HOME>/.codex/sessions/` holds unrelated personal chats (chat-app security questions, unrelated local tools/downloads). **NEVER run `makefun bundle` with default auto-discovery**: always pass `--no-discover` plus the explicit per-entry `--session` list below, and verify `dry.sessions` contains zero unrelated files.
     - Exclude `2026/12/27/rollout-2026-12-27T05-49-25-01a2b454-7b15-7e91-ab07-6869426ffe85.jsonl` (`prov-locator1`, `L108-L284` inspects unrelated local repos `gemlatch` and `muse-orca-bridge`; it wrote no entry code).

---

## 4. Provenance Readiness & Why Game of Life R Fails

Official `node cli/makefun.mjs bundle --no-discover --dry-run --json` and `node cli/makefun.mjs check --transcripts` (kit level 231) were personally run against each candidate's verbatim sessions:

| Metric | WeightedTile W (9 sessions) | TSP V2 (7 sessions) | KenKen Cage B (7 sessions) | Game of Life R (7 sessions) | Game of Life B Fallback (`418984a9`, 7 sessions) |
|---|---:|---:|---:|---:|---:|
| `bundle --dry-run` `system_prompt` | `in-session` (9/9) | `in-session` (7/7) | `in-session` (7/7) | `in-session` (7/7) | `in-session` |
| `bundle --dry-run` `instructions` | `collected` (2 files) | `collected` (2 files) | `collected` (2 files) | `collected` (2 files) | `collected` |
| `bundle --dry-run` `mcp_servers` | `[]` (none used) | `[]` (none used) | `[]` (none used) | `[]` (none used) | `[]` |
| `bundle --dry-run` `parents_missing` | `0` | `0` | `0` | `0` | `0` |
| `bundle --dry-run` `run.missing` | 1: `prompt` only | 1: `prompt` only | 1: `prompt` only | 1: `prompt` only | 1: `prompt` only |
| `check` `thinking_in_window` | **PASS** (2,302 ts) | **PASS** (1,835 ts) | **PASS** (1,716 ts) | **PASS** (1,820 ts) | **PASS** |
| `check` `thinking_reproduces` (>=30%) | **PASS** (`127/145 = 87.5%`, `main.py` 127) | **PASS** (`165/404 = 40.8%`, `main.py` 164) | **PASS** (`202/267 = 75.6%`, `main.py` 173) | **FAIL** (`108/403 = 26.7%` w/ `verify.py`; `27/202 = 13.3%` w/o `verify.py`) | **PASS** (`126/392 = 32.1%`, `main.py` 45) |
| `check` `thinking_turns` (>=5) | **PASS** (152) | **PASS** (135) | **PASS** (145) | **PASS** (154) | **PASS** (154) |
| `check` `thinking_revised` (>=2) | **PASS** (4 msgs) | **PASS** (3 msgs) | **PASS** (8 msgs) | **PASS** (2 msgs) | **PASS** (2 msgs) |
| `check` `thinking_own_work` | **PASS** (127/145, 0 copied) | **PASS** (165/404, 0 copied) | **PASS** (202/267, 0 copied) | **PASS** (108/403, 0 copied) | **PASS** (126/392, 0 copied) |

### Root Cause of Game of Life R Failure & Executable Fix
- **Why R failed**: In `rollout-2026-12-27T18-18-51-01a2b702-9e01-7d00-a08b-95b5916cb8ac.jsonl`, the builder defined a JS helper inside Codex's `node_repl` (`exec`) tool (`L123`: `store("add", ...)`) and wrote `ultra/packed.py` (`L151`) and `ultra/cached.py` through `eval(load('add'))(...)`, then assembled `ultra/shortlist/main.py` via `ultra/trial.py`. Official `cli/makefun.mjs` (level 231) does not extract nested `tools.apply_patch` calls inside `node_repl` `exec`, so R's new lines earned **0** authored lines while replacing 18 of B's 45 authored lines (`45 -> 27`, dropping total authorship from `126/392 = 32.1%` to `108/403 = 26.7%` with `verify.py`, and `27/202 = 13.3%` without `verify.py`). Per `cli/makefun.mjs:L150006`, a line's first appearance decides its class — lines already printed in tool outputs (`ultra1814`/`blind2147`) cannot become `authored` merely by re-writing them later.
- **Executable Fix A (Recommended, zero risk, ready now)**: **Fall back to frozen Game of Life B (`gameoflife-astra-20261226/entry@418984a9338689f64f93752d1ae0a12ef27a5adf`, 3 files: `LICENSE`, `main.py`, `verify.py`, 17,341 B)**. Personally verified `thinking_reproduces = 126/392 = 32.1%` PASS. Verified in `cli/makefun.mjs:L131689` (`SOURCE_EXTENSIONS`) that `.md` (`README.md`) is **not** counted in the denominator, so adding `README.md` preserves `32.1% >= 30%`. Re-run `grade-local` on `418984a9` once RAM >= 1,536 MiB before packaging.
- **Executable Fix B (Only if Martin insists on R's ~9.96% speedup before 12:00 CST)**: Do NOT copy/read `ultra/shortlist/main.py`. Before 12:00 CST, only if feasible without contradicting the `read`-first rule across included sessions, implement fresh code via direct standard `apply_patch` / file-write tool calls on top of `418984a9` and prove `thinking_reproduces >= 30%` via `cli/makefun.mjs check`. Because including `ultra1814`/`blind2147` marks already-printed lines as `read`, **Fix A is strongly recommended**.

### Shared Provenance Rules (All 4 Entries)
- **No GPG, no manual deletion, no hand-packed bare rollouts**: every bundle must be produced strictly by `node cli/makefun.mjs bundle` directly from the verbatim `.jsonl` files under `$CODEX_HOME/sessions/`.
- **`--prompt-origin other` truthfulness gate**: Per `cli/makefun.mjs:L143832` and `RULES.txt`, `--prompt-origin other --prompt-file <file> --prompt-via "<one line>"` is valid **only** when Martin typed his original prompt in another app/channel that cannot be uploaded as a session (never to bypass a carryable local parent chat; if a carryable local parent session initiated `run_5706b591f0cc`, use `--prompt-origin handed-off --parent-session <file>`). Main session must place Martin's verbatim message (word for word, never a summary or worker brief) in a private UTF-8 file **outside** all git repositories.
- Note: `thinking_priced` reports a non-blocking warning (`0.0% priced` for `gpt-6.3-astra`), which does **not** reject entries (`status: "pass"`).

### Exact Required Verbatim Session Files per Entry

All paths are relative to `$CODEX_HOME/sessions/`. Full byte counts and SHA-256 digests are pinned in [evidence/session-manifests.json](evidence/session-manifests.json).

1. **WeightedTile W (`0fa85184`) — 9 sessions**:
   - `2026/12/26/rollout-2026-12-26T22-30-37-01a2b2c2-be13-7ca1-8955-9b3161d797b3.jsonl` (`preRun`)
   - `2026/12/27/rollout-2026-12-27T00-12-00-01a2b31f-9093-7b22-942d-2171e4680a9f.jsonl` (`plan`)
   - `2026/12/27/rollout-2026-12-27T01-48-42-01a2b378-19bf-7d00-aaf9-b4326e1d756c.jsonl` (`build`, wrote B)
   - `2026/12/27/rollout-2026-12-27T03-49-49-01a2b3e6-fd34-7752-8f1f-c5490876b896.jsonl` (`blind`)
   - `2026/12/27/rollout-2026-12-27T04-11-59-01a2b3fb-46be-76d2-aa6f-6150f3744423.jsonl` (`plan2`)
   - `2026/12/27/rollout-2026-12-27T04-48-43-01a2b41c-e95e-7232-b8e0-994d20a8e128.jsonl` (`build2`)
   - `2026/12/27/rollout-2026-12-27T05-08-48-01a2b42f-4b8a-70a0-91bc-e97183777615.jsonl` (`blind2`)
   - `2026/12/27/rollout-2026-12-27T18-18-23-01a2b702-2fbb-7263-9ba3-34212edb486f.jsonl` (`ultra1814`, **WROTE W**)
   - `2026/12/27/rollout-2026-12-27T19-30-16-01a2b743-ffc8-7423-bed1-f343720e4e9c.jsonl` (`blind1927`, KEEP W)
   - *(Exclude `prov-locator1` `01a2b454-7b15-...`: inspected unrelated repos and wrote no entry code.)*

2. **Exact TSP V2 (`45df0aae`) — 7 sessions**:
   - `2026/12/26/rollout-2026-12-26T22-09-49-01a2b2af-b414-72a3-964f-775a2e1aeee4.jsonl` (`preRun`, **WROTE V2**)
   - `2026/12/27/rollout-2026-12-27T03-48-59-01a2b3e6-377f-79d1-b648-3499b0547200.jsonl` (`plan`)
   - `2026/12/27/rollout-2026-12-27T04-09-43-01a2b3f9-3672-7da1-b427-bb175b8467ea.jsonl` (`build`)
   - `2026/12/27/rollout-2026-12-27T04-29-33-01a2b40b-5e42-7720-af6e-cfe9edd2152e.jsonl` (`blind`)
   - `2026/12/27/rollout-2026-12-27T04-49-17-01a2b41d-6cc8-79f0-bd99-934acb7f380a.jsonl` (`plan2`)
   - `2026/12/27/rollout-2026-12-27T18-17-23-01a2b701-42ad-72e0-bb52-54c89068199e.jsonl` (`ultra1814`)
   - `2026/12/27/rollout-2026-12-27T20-30-03-01a2b77a-bbed-78e0-a038-7a6bec05bfed.jsonl` (`blind2027`, KEEP V2)

3. **KenKen Cage B (`5dbb7e49`) — 7 sessions**:
   - `2026/12/26/rollout-2026-12-26T22-09-18-01a2b2af-3ae2-74f3-ad35-ae20b93fa925.jsonl` (`preRun`, wrote A + `build.py` + `domains.txt`)
   - `2026/12/27/rollout-2026-12-27T03-48-46-01a2b3e6-0663-7760-a321-d383de6e93d3.jsonl` (`plan`)
   - `2026/12/27/rollout-2026-12-27T04-09-32-01a2b3f9-08a5-7270-8757-693c3f48c3e4.jsonl` (`build`, **WROTE B/BN**)
   - `2026/12/27/rollout-2026-12-27T04-29-22-01a2b40b-31c3-73f3-8123-643eb49f7785.jsonl` (`blind`, KEEP B)
   - `2026/12/27/rollout-2026-12-27T04-49-05-01a2b41d-3fbc-7fd0-9815-48f3fd952537.jsonl` (`plan2`)
   - `2026/12/27/rollout-2026-12-27T18-18-37-01a2b702-643b-7f11-844d-9f250194443f.jsonl` (`ultra1814`)
   - `2026/12/27/rollout-2026-12-27T20-30-22-01a2b77b-0351-72a1-b5e4-839335deeb23.jsonl` (`blind2027`, KEEP B)

4. **Game of Life — 7 sessions (if Fix A fallback to B `418984a9` is approved; at minimum the first 5 sessions, and including `ultra1814`+`blind2147` keeps B at `126/392 = 32.1%` PASS)**:
   - `2026/12/26/rollout-2026-12-26T22-30-50-01a2b2c2-f35d-7b32-9499-87527500f3c1.jsonl` (`preRun`, **WROTE B**)
   - `2026/12/27/rollout-2026-12-27T03-48-31-01a2b3e5-cc9f-7582-8b14-7d706c8a2a20.jsonl` (`plan`)
   - `2026/12/27/rollout-2026-12-27T04-09-21-01a2b3f8-dd2e-7483-8a8f-d85cb793dec6.jsonl` (`build`)
   - `2026/12/27/rollout-2026-12-27T04-29-11-01a2b40b-05b9-7930-be1e-dfab431969c8.jsonl` (`blind`, KEEP B)
   - `2026/12/27/rollout-2026-12-27T04-48-54-01a2b41d-132e-7610-ae27-3b85d4529ec0.jsonl` (`plan2`)
   - `2026/12/27/rollout-2026-12-27T18-18-51-01a2b702-9e01-7d00-a08b-95b5916cb8ac.jsonl` (`ultra1814`)
   - `2026/12/27/rollout-2026-12-27T21-49-05-01a2b7c3-1762-7b13-af38-9b88607b1048.jsonl` (`blind2147`)

*(Plus, if a new packaging session commits `README.md` or `.makefun/owner.json`, check whether that session also needs inclusion.)*

---

## 5. Entry Transaction Gas Need (`SOL = 0`) — Authoritative Finding for Martin

Verified directly from official `make.fun/skill.md` (`five-runbook-20261227/guide.md:L678-L689`), all four `*-requirements.json`, and `cli/makefun.mjs` (`cli/entry-fee.ts:L403686-L404340`):

1. **Entry submission itself needs 0 SOL**: Submitting (`POST /api/competitions/<slug>/submissions`) uses an **off-chain** Ed25519 signature (`entry_message` / `entry_signature`), not an on-chain Solana transaction.
2. **Entry-fee payment (`$0.40 + $0.40 + $0.95 + $0.95 = $2.70 USDC`)**:
   - **Normally (wallet-paid)**: An entry-fee transfer is an on-chain Solana transaction (`fee_payer_kind: "wallet"`) where the paying wallet pays the Solana network fee in **SOL** (plus ATA rent if creating a creator's USDC token account).
   - **All 4 bounties avoid creator ATA rent**: Every one of our four `*-requirements.json` specifies `creator_note: "...The creator's share is added to their make.fun balance..."` (`creator_to_balance = true`), meaning the creator's share routes to make.fun's existing reward token account — no new creator ATA is created when house-paid.
   - **Gasless `SOL = 0` (USDC-only) path EXISTS via `fee_payer: "house"`**:
     - `cli/entry-fee.ts:L404033` confirms `node cli/makefun.mjs fee pay <slug> --keypair <file>` **automatically requests `{ payer_wallet, fee_payer: "house" }`**.
     - When the live server offers it (`house_payer.offered === true` and `house_payer.left_today > 0`), the server returns `fee_payer_kind: "house"` with make.fun's key as `fee_payer` (signing last at submit), no `CreateIdempotent`, and no System Program — **requiring 0 SOL (USDC only)** (`cli/entry-fee.ts:L403986`).
   - **CRITICAL CONDITION FOR MARTIN (`SOL = 0`)**: `house_payer.offered` and `house_payer.left_today` are **live server settings/quotas** that cannot be guaranteed offline. If `house_payer.offered === false` or `left_today < 4` when paying, `fee pay` falls back to `fee_payer_kind: "wallet"` (printing `house_payer.why_not.detail`), which **will fail with `SOL = 0`** unless Martin either:
     - **(a)** checks `node cli/makefun.mjs fee show <slug> --json` (read-only) first — if `house_payer.offered` is `false` or `left_today < 4`, sends a tiny SOL gas buffer (~0.005–0.01 SOL) to the paying wallet before paying, OR
     - **(b)** pays from cleared unclaimed make.fun winnings (`--from-winnings`, requires 0 SOL).
3. **Future prize claim (if an entry wins)**: Claiming from escrow normally costs ~0.0025 SOL (tx fee + receipt/ATA rent), **unless** using `--sol-from-prize` (`sol_top_up`), which lets make.fun's hot wallet pay the SOL and deduct its equivalent from the USDC prize (`guide.md:L495-L498`).

---

## 6. Exact Next Packaging Steps (Only After Martin Final Confirm)

**Do NOT execute any step below until Martin explicitly confirms**: (1) Game of Life fallback decision (Fix A = frozen B `418984a9` vs Fix B), (2) verbatim original prompt + true origin (`other` vs `handed-off`), (3) privacy consent for `AGENTS.md`/`config.toml` and `--redact` terms, and (4) per-problem payment & submission authorization.

For each approved problem in recommended order (**WeightedTile W $0.40 → Game of Life B $0.40 → KenKen Cage B $0.95 → TSP V2 $0.95**):
1. **Live pre-check (read-only, no wallet spend)**: Check `node cli/makefun.mjs fee show <slug> --json` (`house_payer.offered`, `house_payer.left_today`, `paid`, `amount_usd`), `node cli/makefun.mjs status --competition <slug> --json` (quota & open state), and kit level (`x-makefun-kit-level` vs local 231). If `house_payer.offered` is `false` or `left_today` cannot cover remaining entries, ask Martin to top up ~0.005–0.01 SOL before paying.
2. **Prepare dedicated public GitHub entry repository** (never submit `fenghu-163/makefun-entries`!):
   - Create a fresh public repo (created after bounty `opensAt`) under Martin's linked GitHub account (or include `.makefun/owner.json` if unlinked).
   - Push the exact verified clean tree:
     - **WeightedTile W**: `weightedtile-ultra1814/line@0fa85184` (`LICENSE`, `main.py` blob `c7ffbb29`) + bounty `README.md` (from `requirements.how_to_submit.readme_template` with all 3 live badges)
     - **Game of Life (Fix A)**: `gameoflife-astra-20261226/entry@418984a9` (`LICENSE`, `main.py` blob `59fb5bd7`, `verify.py` blob `ab41bc23`) + bounty `README.md`
     - **KenKen Cage B**: `kenkencage-build-20261227/entry@5dbb7e49` (`.gitattributes`, `LICENSE`, `build.py`, `domains.txt` SHA `4c7044a0`, `main.py` blob `16838d12`) + bounty `README.md`
     - **TSP V2**: `tsp-astra-20261226/entry@45df0aae` (`LICENSE`, `main.py` blob `1399efcc`, `verify.py` blob `01a4630d`) + bounty `README.md`
   - Set GitHub repo About homepage (`requirements.how_to_submit.repo_about.homepage`) and topic `makefun`. Record the new 40-char HEAD SHA and verify `git status --porcelain` is empty.
3. **Official bundle dry-run & creation (single-core, RAM >= 1,536 MiB, scratch inside project dir outside entry repo)**:
   - Run `node cli/makefun.mjs bundle --repo <entryRepo> --no-discover --prompt-origin other --prompt-file <privatePromptFile> --prompt-via "<truthful one-line origin>" --session <file1> ... [--redact <term>...] --dry-run --json`.
   - Confirm `run.missing` is `[]`, `manifest.run` is present, `sessions` matches the exact manifest (0 unrelated personal chats), and inspect redactions/warnings privately.
   - Run the identical command with `--out <privateOut.tar.gz>` (outside all repos) and verify `bundle_sha256`.
4. **Final local gate on the exact final commit + bundle**:
   - Run `node cli/makefun.mjs check --kit . --repo <entryRepo> --transcripts <privateOut.tar.gz> --json` — require **0 failed checks** (including `repo_readme`, `thinking_reproduces >= 30%`, `transcripts_run_record`).
   - Run `node cli/makefun.mjs grade-local --kit . --bot <entryRepo> --commit <finalSha> --driver process --bundle <privateOut.tar.gz> --json` — require `valid=true`, `100/100`, `l1.reproduced=true`.
5. **Payment & submission (only after per-problem Martin confirm)**:
   - Confirm live quote & fee payer (`house` vs `wallet`), obtain Martin's per-entry confirmation, pay once, verify `paid=true`, submit with fresh signature, and archive `submission_id` + receipt privately before **13:00 CST**.

---

## 7. Memory Hard Gate Log

| Phase | Available RAM (MiB) | Gate (`>= 1536` heavy, `1024-1536` light, `< 1024` wait) |
|---|---:|---|
| Initial workspace check | 2,503.5 | PASS |
| Fidelity check | 1,945.0 | PASS |
| Official `grade-local` (WT W / TSP V2 / KenKen B / Life R) | 1,928.4 / 1,911.8 / 1,915.1 / 1,908.6 | PASS (single-core) |
| Independent oracles (WT W / TSP V2 / KenKen B / Life R) | 1,914.0 / 1,875.8 / 1,873.9 / 1,871.5 -> end 1,873.1 | PASS (single-core) |
| First provenance attempt | 1,386.9 | **BLOCKED (gate enforced; switched to light reads)** |
| Official `bundle --dry-run` + `check` (WT W / TSP V2 / KenKen B / Life R) | 1,783.7–1,810.0 -> end 1,768.8 | PASS (single-core) |
| Minimal Life R check (no `verify.py`) | 1,638.2 | PASS (single-core) |
| Life B fallback `check` (`418984a9`) | 1,842.6 | PASS (single-core) |
| Optional Life B fallback `grade-local` | 937.1 | **SKIPPED (gate enforced; < 1,024 MiB)** |
| Final light report assembly | 1,287.5 | Light-only (no heavy compute) |
