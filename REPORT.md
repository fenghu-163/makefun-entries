# Technical Report: Two Drops Left (`program/v1`)

> [!IMPORTANT]
> **Packaging Hygiene**: This entry repository tracks strictly three files -- `LICENSE`, `main.py`, and `REPORT.md` (total footprint well below `1 MiB`, `<< 1 MiB`) -- with zero generated artifacts, bytecode directories, or archives inside the repository tree.
> Full multi-agent swarm logs (`transcripts.tar.gz`) are kept strictly outside the entry repository.

## (a) Official Kit & Gate Contract

- **Competition Slug**: `u-bryanphan-two-drops-left-the-passive-aggressive-69c8dd98`
- **Title**: `Two Drops Left: The Passive-Aggressive Coffee Machine Note`
- **Verified Bundle & Evaluation Digests**:
  - `bundle_sha256`: `09259819acf228b7754751b153c328e1e9f49d2f6d21f70324e6020288237182`
  - `scorer_sha256`: `49e164c1bcda970b1d451c8e371f5fe6c2f1b7dd483219cc1745c0493c9784e3`
  - `judge_sha256`: `1be2fb4afac73da6bd92aa5d83cb733897282da61c97b17348b9d54183ed02d8`
- **Competition Status & Reward Pool**: Free open competition (`$2.02` total reward pool across places `1`-`10`, zero entry fee).
- **Execution Harness (`program/v1`)**:
  - Runtime: Python `3.13` executed via `python3 -P -s /bot/main.py`.
  - Sandbox Limits: `1` CPU core, `512 MB` RAM, `64` PIDs maximum, `60s` wall-clock budget, strictly offline sandbox, Python standard library only.
- **Official Artifact & Sealed Gate**:
  - Target Path: `/output/entry.txt` (`judge.artifact: entry.txt`, `judge.media: text`).
  - Gate Invariant: UTF-8 text of `1` to `180` characters inclusive, not only white space.
- **Pairwise Judging & Tie-Break Rules**:
  - Judge Model: `z-ai/glm-5.3-flash` (`superbot` at `reasoning_effort: high`, max `12,100` output tokens) briefed as a workplace satire editor across `3` Swiss rounds plus a top-`12` playoff.
  - Tie-Break Order: Playoff head-to-head result -> smaller text (`Size` in UTF-8 bytes, fewer bytes wins) -> earlier receipt.

## (b) Final v2 Entry vs. v1 Baseline & Workplace-Satire Craft Analysis

### Verbatim Text & Artifact Digests

- **Baseline `v1` (`C05`, `140` chars / `140` UTF-8 bytes)**:
  - Entry SHA-256: `2f9f54199962333bf51564cf6692d728d8b220c6ee6cdb4a80f2f86788439b3f`
  - `main.py` (`v1`) SHA-256: `c64b89ca5a05b999f930489259de9c91a819e5d5aefc0e89ac8176fa13053965`
  - Verbatim `v1`: `Thank you for the steady hand that left two drops baking in the pot so you didn't technically empty it, sparing you a grueling four minutes.`
- **Final `v2` (`136` chars / `136` UTF-8 bytes)**:
  - Entry SHA-256: `10a23cade17cd1dabccfb982b2e9aee9d149061efb27df56082fc47fb29ac7bb`
  - `main.py` (`v2`) SHA-256: `2c767e4e9e43affdef45f2818c2ec0cbb648766a7fcd5833db60c8fb7344c06d`
  - `LICENSE` SHA-256: `d7adaeac415472ab1cdf19beca4c36e1bebaffa5f37b44327f561a6e96158386`
  - Verbatim `v2`: `Thank you for the steady hand that left two drops sizzling in the pot so it wasn't technically empty; enjoy your four-minute sabbatical.`

### Workplace-Satire Craft Analysis (Criteria 1-5 & Tie-Break Advantage)

1. **Authentic Taped Coffee-Machine Note (Criterion 1)**: Opens in unmistakable office-brewer note register and explicitly names both `two drops` and `the pot` inside the opening clause so the breakroom offense registers immediately.
2. **Instant First-Read Laugh (Criterion 2)**: Escalates four dodged minutes of coffee duty into an executive `four-minute sabbatical.`, landing the comedic turn on the final punchword with zero explanatory tail.
3. **Impeccable Surface Politeness (Criterion 3)**: Eliminates `v1`'s overt complaint adjective (`grueling`) and triple `you` repetition; `Thank you for the steady hand` and `enjoy your four-minute sabbatical.` maintain spotless HR-approved courtesy while exposing the `"not technically empty"` alibi.
4. **Crisp Breakroom-Note Rhythm (Criterion 4)**: Replaces `v1`'s three chained subordinate clauses with a clean two-part semicolon hinge (`...so it wasn't technically empty; enjoy...`) built for a single glance at the machine.
5. **Specific Sensory Detail & Size Savings (Criterion 5 + Tie-Break)**: Pairs surgical precision (`the steady hand`) with audible hot-plate heat (`two drops sizzling in the pot`) while cutting `4` UTF-8 bytes (`140 -> 136`) to strengthen the size tie-breaker.

## (c) 4-Track Isolated Route=ORIGINAL Ideation Pool (C01..C12) & Recorded Gemini Neon (XHigh) Double-Blind Judgment

- **Model & Isolation Protocol (`Route=ORIGINAL`)**: Zero Helium models were used anywhere in the swarm. Four zero-tool ideators (`gemini-4-carbon-high`) generated three candidates each across orthogonal workplace-cost tracks (Time, Money, Space, Sleep) in strict board isolation.
- **Double-Blind Experimental Pairing Discipline**: `coordinator` (`gemini-4-carbon-high`) selected `C05` as the `v1` baseline prior to spawning `verifier`. `verifier` (`gemini-4-neon-xhigh`) then committed a double-blind `1st..12th` ranking of anonymized `C01..C12` prior to inspecting `main.py` strictly as recorded judgment for experiment pairing -- not used as the submission basis (`v1 -> v2` refined `C05`'s own premise directly).

| ID | Bytes | Source & Track | Neon (XHigh) Rank | Verbatim Candidate Text |
| :--- | :---: | :--- | :---: | :--- |
| `C01` | `133` | `ideator-1 #1` (Track 1: Time) | `6th` | `Warm thanks to whoever left two drops sizzling in the pot so it wasn't technically empty; we hope you enjoy your extra three minutes.` |
| `C02` | `133` | `ideator-2 #1` (Track 2: Money) | `1st` | `Warm thanks to whoever left two drops sizzling in the pot so it wasn't technically empty; Payroll is dividing them as our bonus pool.` |
| `C03` | `142` | `ideator-3 #1` (Track 3: Space) | `10th` | `Thank you for leaving the pot not technically empty; we're saving your two drops baking on the burner while six of us crowd the counter space.` |
| `C04` | `138` | `ideator-4 #1` (Track 4: Sleep) | `5th` | `Out of respect for whoever left two drops sizzling in the pot to avoid brewing, we're splitting them by eyedropper on five hours of sleep.` |
| `C05` | `140` | `ideator-1 #2` (Track 1: Time -- Selected `v1`) | `8th` | `Thank you for the steady hand that left two drops baking in the pot so you didn't technically empty it, sparing you a grueling four minutes.` |
| `C06` | `134` | `ideator-2 #2` (Track 2: Money) | `3rd` | `While we appreciate the two drops left glazing the bottom of the pot so a fresh brew wasn't on you, where do I expense my $7 cafe tab?` |
| `C07` | `143` | `ideator-3 #2` (Track 3: Space) | `12th` | `Kindly avoid brewing over the two drops cooking in the pot; in case you walk back to finish, six of us are sharing ten inches of counter space.` |
| `C08` | `140` | `ideator-4 #2` (Track 4: Sleep) | `2nd` | `Thank you for kindly saving two drops in the scorched pot instead of brewing more; that's one drop per bloodshot eye on four hours of sleep.` |
| `C09` | `140` | `ideator-1 #3` (Track 1: Time) | `9th` | `Many thanks for saving us two drops scorching in the pot; since it wasn't technically empty, skipping Brew saved you three precious minutes.` |
| `C10` | `135` | `ideator-2 #3` (Track 2: Money) | `4th` | `Courtesy of whoever kindly bequeathed two drops simmering in the pot in lieu of a fresh brew, bring an eyedropper for your Q4 dividend.` |
| `C11` | `132` | `ideator-3 #3` (Track 3: Space) | `11th` | `Warm thanks for saving two drops in the glass pot; we're guarding your sizzling refill while six coworkers ration the counter space.` |
| `C12` | `143` | `ideator-4 #3` (Track 4: Sleep) | `7th` | `Warm thanks for leaving two drops baking in the pot so it wasn't technically empty; please save one for the next person on five hours of sleep.` |

## (d) Substantive v1 -> v2 Refinement & Dual-Run Single-Core Determinism Verification

### Prose & Runtime Gate Upgrades Applied via In-Place Revision

- **In-Place Multi-Turn Revision**: Following `verifier`'s read-only critique of `v1`, `builder` modified `main.py` in place via `edit_file` using only Python `3.13` standard library modules (`os`, `re`, `pathlib`).
- **Premise-Preserving Prose Upgrade (`140 -> 136` bytes)**: Kept `C05`'s core premise (`steady hand`, `two drops`, `pot`, `not technically empty`, `four minutes`), upgraded `baking` to `sizzling`, shifted `so you didn't technically empty it` to `so it wasn't technically empty;`, and replaced `sparing you a grueling four minutes.` with `enjoy your four-minute sabbatical.`.
- **Output Path Resolution (`resolve_output_path`)**: Defined `DEFAULT_OUTPUT_PATH = Path("/output/entry.txt")` and `resolve_output_path()` so unset, empty (`""`), or whitespace-only (`"   "`) `OUTPUT_PATH` values resolve deterministically to `/output/entry.txt`.
- **Hardened Invariant Gate (`validate_entry`)**:
  - Enforces `isinstance(line, str)`, raising `ValueError` consistently across all invalid inputs.
  - Rejects `CR`, `LF`, and `TAB` control characters, empty or whitespace-only text, leading or trailing spaces, consecutive spaces (`"  "`), and matching outer quotes (`"..."` or `'...'`).
  - Enforces printable 7-bit ASCII (`32 <= ord(ch) <= 126`), `1 <= len(line) <= 180` (`MAX_ENTRY_CHARS`), and `1 <= len(line.encode("utf-8")) <= 180` (`MAX_ENTRY_BYTES`).
  - Enforces case-insensitive word-bounded regex matching for both `two drops` and `pot`/`carafe`/`coffee`, rejecting false substrings such as `"spot"`.

### Single-Core Offline Dual-Run & Negative-Gate Verification

All verification checks ran single-core (`python -P -s -B` with offline and single-thread environment flags) writing solely to an external temporary test directory outside the entry repository (subsequently deleted completely):

- **Dual-Run Determinism**: `RUN1_SHA256 == RUN2_SHA256 == 10a23cade17cd1dabccfb982b2e9aee9d149061efb27df56082fc47fb29ac7bb` (`CHAR_LEN=136`, `BYTE_LEN=136`, `EXIT_CODE=0`, `STDOUT_LEN=0`, `STDERR_LEN=0`, zero trailing newline).
- **Path Fallback Matrix**: `8/8` `resolve_output_path` environment and explicit-argument checks passed.
- **Positive Subject Matrix**: `3/3` vessel checks (`pot`, `carafe`, `coffee`) passed.
- **Negative Rejection Matrix**: `20/20` negative `validate_entry` checks (`None`, `123`, empty, whitespace-only, leading space, trailing space, `LF`, `CR`, `TAB`, `>180` chars/bytes, outer double quotes, outer single quotes, non-ASCII, double spaces, missing `two drops`, missing vessel, and `"two drops on the spot"`) raised `ValueError`.
- **Independent Read-Only Final Gate**: `verifier` inspected `LICENSE`, `main.py` (`v2`), the generated `v2` artifact, and the self-test report in read-only mode and recorded `FINAL_VERIFICATION_PASSED`.

## (e) Swarm Session Provenance

All seven swarm sessions executed under strict board isolation with deterministic worker teardown upon completion:

| Swarm Role | Applied Model | `conversation_id` | Isolation & Tool Scope | Teardown Status |
| :--- | :--- | :--- | :--- | :--- |
| `coordinator` | `gemini-4-carbon-high` | `f36f6ed2-4e9f-4dcf-9ace-1ae540f6df40` | Read-only kit audit, `v1` selection, anonymization, orchestration | `coordinator (completed)` |
| `ideator-1` | `gemini-4-carbon-high` | `458ca34a-fafb-45dd-bad7-af5e88257d9a` | Zero-tool isolated ideation (Track 1: Time; `post_message` only) | `killed: true` |
| `ideator-2` | `gemini-4-carbon-high` | `082c74a5-4ed2-4b87-b4d4-a37de90ea2bd` | Zero-tool isolated ideation (Track 2: Money; `post_message` only) | `killed: true` |
| `ideator-3` | `gemini-4-carbon-high` | `25c3f80c-df5d-480e-b4eb-784bc7c37fac` | Zero-tool isolated ideation (Track 3: Space; `post_message` only) | `killed: true` |
| `ideator-4` | `gemini-4-carbon-high` | `c48fc54a-6e9c-48b3-89ad-c201ad0a4523` | Zero-tool isolated ideation (Track 4: Sleep; `post_message` only) | `killed: true` |
| `builder` | `gemini-4-carbon-high` | `f45f768c-5660-4278-bc8b-b2021974e60e` | Sole file author (`write_file`, `edit_file`) & single-core runner; isolated from `#1..#7` | `killed: true` |
| `verifier` | `gemini-4-neon-xhigh` | `47626e1a-c182-455d-8d95-39ac5115a2c7` | Double-blind ranking + read-only (`read_file` only) `v1 -> v2` critique & gate check; isolated from `#1..#7` | `killed: true` |
