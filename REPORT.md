# One-Line Recipe for the Perfect Grilled Cheese Sandwich — Engineering Report

> [!IMPORTANT]
> Packaging hygiene: the entry repository tracks ONLY `LICENSE`, `main.py`, and `REPORT.md` (`<< 1 MiB` total). Raw session transcripts (`transcripts.tar.gz`) are stored strictly outside the entry repository.

## 1. Official Competition & Gate Contract

- **Slug:** `u-zbgdsb-one-line-recipe-for-the-perfect-grilled-7f00ba6b` (`One-Line Recipe for the Perfect Grilled Cheese Sandwich`)
- **Kit `bundle_sha256`:** `27fb762faadcabf15d072433f5aa73c4a91cd954e86017700431479a5658d6ad`
- **Format & Harness:** Free open competition on the `program/v1` harness, executing `python3 -P -s /bot/main.py` inside an offline Python 3.13 sandbox (`1` CPU, `512 MB` RAM, `64` PIDs, `60s` wall budget).
- **Hard Gate:** `/output/entry.txt` must be UTF-8 text between `1` and `200` characters and not whitespace-only (`Valid` column: `1` or `0`).
- **Pairwise Judge & Tie-Break:** `z-ai/glm-5.3-flash` (`superbot`, `reasoning_effort: high`, up to `12,100` output tokens) compares Entry A vs. Entry B in both orders across `3` Swiss rounds plus a top-`12` playoff under the 5-criterion cookbook-editor brief. Exact win-rate ties break by playoff head-to-head, then smaller text (`Size` in UTF-8 bytes, fewer bytes wins), then earlier receipt.

## 2. Final v2 Entry vs. v1 Baseline & Cookbook-Editor Craft Analysis

### Verbatim Baseline & Final Outputs

| Version | Source | Chars | UTF-8 Bytes | Output SHA-256 | `main.py` SHA-256 |
| --- | --- | ---: | ---: | --- | --- |
| `v1` baseline | `C03` | `194` | `194` | `34dd0c51816df8e733f265ee8e69ddd12bc2404fdae7eb393c15a5db35433cc6` | `f5c8f40c0c1c5553b0127c9e1a44ef2806a3fa059e19ad9883433a2bdb31fdb6` |
| `v2` final | `C03` refined | `192` | `192` | `1a9f7019c053ff54f24fb67fca5f055ce68bde84bb40659292fed48368ab546d` | `7f87e89f6926fb1e7c5df91c6bf606545faa00dadc1561e9d36282b0eae384a7` |

- **`v1` baseline (`194` bytes):**
  `Spread 2 tbsp butter outside two 1/2-inch sourdough slices around 2 oz grated cheddar, 1 oz Gruyere, add 1 tsp water on low 275F iron, lid 4 min, uncover, flip 4 min crisp, rest 1 min on a rack.`
- **`v2` final (`192` bytes):**
  `Grate 2 oz cheddar, 1 oz Gruyere on 2 half-inch sourdough slices, rub 2 tbsp butter outside, cover on low 275F iron beside 1 tsp water 4 min, uncover, flip 4 min to gold, rest 1 min on a rack.`

### Criterion-by-Criterion Cookbook-Editor Evaluation (`v2`)

1. **Structural Pillars & Balance:** Specifies exact bread (`2 half-inch sourdough slices`), a fresh-grated 2:1 melt-and-flavor cheese blend (`2 oz cheddar, 1 oz Gruyere`), and explicit exterior crust fat (`2 tbsp butter outside`) without filler words.
2. **Low-Heat Control & Timing:** Anchors thermal control with `low 275F iron`, pairing an initial `4 min` covered phase with a second `4 min` uncovered flip so the core melts before the exterior scorches.
3. **Repeatable Physical Mechanism:** Uses a two-stage moisture-and-crisp sequence: placing the sandwich `beside 1 tsp water` under a cover builds targeted steam melt without wetting the crust, then `uncover` and `rest 1 min on a rack` vents residual bottom steam so both sides stay crisp.
4. **Sensory Doneness & Real-World Patience:** Names an unmistakable visual cue (`to gold`) and honors real cooking restraint (`4 min` per side plus `1 min` rack rest) rather than rushing high-heat assembly.
5. **Single-Sentence Economy:** Fits inside a crisp, punctuation-clean `192`-byte single ASCII sentence (`8` bytes under the `200`-char ceiling), preserving full instructions while gaining tie-break headroom over `194`-to-`200`-byte peers.

## 3. 4-Track Isolated Route=HELIUM Ideation Pool (C01..C12) & Recorded Gemini Neon (XHigh) Double-Blind Judgment

To separate candidate generation from blind evaluation, `coordinator` (`gemini-4-carbon-high`) reviewed all `12` isolated `gemini-helium-high` candidates and locked `C03` as `v1` *before* spawning `verifier`. `verifier` (`gemini-4-neon-xhigh`) then committed its `1st..12th` double-blind ranking *before* reading `main.py`. Neon's blind ranking was recorded strictly for experiment pairing and judgment analysis rather than used as the submission basis; `v1 -> v2` refined `C03`'s own recipe and steam-lid plus rack-rest mechanism.

| ID | Bytes | Source & Culinary Track | Neon Blind Rank | Verbatim One-Line Candidate |
| --- | ---: | --- | --- | --- |
| `C01` | `198` | `ideator-1 #1` (Track 1: Inside-First Toast) | `11th` | `Toast insides of two 1/2-inch sourdough slices in 2 tsp salted butter 1 min, low 275F iron, flip, add 2 oz grated sharp cheddar, 1 oz Gruyere, 1 tbsp mayonnaise outside, cover 4 min/side to shatter.` |
| `C02` | `194` | `ideator-2 #1` (Track 2: Cheddar Frico Skirt) | `5th` | `Rub 2 tbsp butter outside two 1/2-inch sourdough slices, add 2 oz grated cheddar, 1 oz Swiss, cover on low 275F iron 4 min/side, fry 1/2 oz cheddar, press 45 sec/side for lacy frico, rest 1 min.` |
| `C03` (`v1`) | `194` | `ideator-3 #1` (Track 3: Steam-Lid + Rack Rest) | `7th` | `Spread 2 tbsp butter outside two 1/2-inch sourdough slices around 2 oz grated cheddar, 1 oz Gruyere, add 1 tsp water on low 275F iron, lid 4 min, uncover, flip 4 min crisp, rest 1 min on a rack.` |
| `C04` | `196` | `ideator-4 #1` (Track 4: Inner Dijon + Pan Press) | `3rd` | `Spread 1 tbsp mayonnaise outside two 1/2-inch sourdough slices, brush 1 tsp Dijon inside, add 2 oz grated sharp cheddar and 1 oz Gruyere, press under a warm pan on low 275F iron 4 slow min a side.` |
| `C05` | `199` | `ideator-1 #2` (Track 1: Inside-First Toast) | `12th` | `Melt 2 tsp salted butter, low 275F iron, toast insides of two 1/2-inch sourdough slices 1 min, flip on 2 oz grated sharp cheddar, 1 oz Gruyere, 1 tbsp mayonnaise outside, cover 4 min/side to shatter.` |
| `C06` | `194` | `ideator-2 #2` (Track 2: Cheddar Frico Skirt) | `8th` | `Brush 1 tbsp mayonnaise outside two 1/2-inch sourdough slices, add 2 oz grated cheddar, 1 oz Jack, cover on low 275F iron 4 min/side, fry 1/2 oz cheddar, press 45 sec/side for frico, rest 1 min.` |
| `C07` | `191` | `ideator-3 #2` (Track 3: Steam-Lid + Rack Rest) | `9th` | `Coat outer crusts of two 1/2-inch sourdough slices in 2 tbsp butter around 2 oz grated sharp cheddar, 1 oz fontina, add 1 tsp water on low 275F iron, lid 4 min, flip 4 min golden, rack 1 min.` |
| `C08` | `198` | `ideator-4 #2` (Track 4: Inner Dijon + Pan Press) | `1st` | `Brush 1 tsp Dijon inside two 1/2-inch sourdough slices, add 2 oz grated sharp cheddar, 1 oz Gruyere, rub 2 tbsp butter outside, press under a pan on low 275F iron 4 min a side to crisp, molten gold.` |
| `C09` | `200` | `ideator-1 #3` (Track 1: Inside-First Toast) | `10th` | `Crisp two 1/2-inch sourdough slices inside-down in 2 tsp salted butter 1 min, low 275F iron, flip, add 2 oz grated sharp cheddar, 1 oz Gruyere, 1 tbsp mayonnaise outside, cover 4 min/side, rest 1 min.` |
| `C10` | `194` | `ideator-2 #3` (Track 2: Cheddar Frico Skirt) | `4th` | `Layer 2 oz grated cheddar, 1 oz Jack in two 1/2-inch sourdough slices, rub 2 tbsp butter outside, cover on low 275F iron 4 min/side, fry 1/2 oz cheddar, press 45 sec/side until lacy, rest 1 min.` |
| `C11` | `194` | `ideator-3 #3` (Track 3: Steam-Lid + Rack Rest) | `6th` | `Layer 2 oz grated cheddar, 1 oz Gruyere in two 1/2-inch sourdough slices, rub 2 tbsp salted butter outside, add 1 tsp water on low 275F iron, lid 4 min, flip 4 min, wait 1 patient min on a rack.` |
| `C12` | `194` | `ideator-4 #3` (Track 4: Inner Dijon + Pan Press) | `2nd` | `Brush 1 tsp Dijon mustard inside two 1/2-inch sourdough slices, add 2 oz grated sharp cheddar, 1 oz Gruyere, rub 2 tbsp butter outside, press on low 275F iron 4 min a side, rest 1 min on a rack.` |

## 4. Substantive v1 -> v2 Refinement & Dual-Run Single-Core Determinism Verification

`main.py` was refined in place from `v1` to `v2` using Python standard-library modules only (`os`, `re`, `pathlib.Path`):

1. **Chronological Prep Action:** Front-loaded `Grate 2 oz cheddar, 1 oz Gruyere` ahead of assembly so the fresh-grating cue reads in real kitchen execution order rather than retrospectively.
2. **Spatial Water Placement:** Replaced ambiguous `add 1 tsp water` with `cover on low 275F iron beside 1 tsp water 4 min`, clarifying that water hits the skillet beside the sandwich rather than soaking the bread.
3. **Clearer Visual Doneness Cue:** Upgraded `flip 4 min crisp` to `flip 4 min to gold`, naming a concrete observable color endpoint alongside the rack rest.
4. **Tighter Prose & Tie-Break Economy:** Switched `two 1/2-inch` to `2 half-inch` and `Spread` to `rub`, dropping output size from `194` to `192` UTF-8 bytes without sacrificing any physical step or quantitative measure.

### Gate Hardening & Verification Summary

- **`resolve_output_path(raw=None)`:** Trims whitespace from explicit arguments or `OUTPUT_PATH`, defaulting deterministically to `/output/entry.txt` when unset or blank.
- **`validate_entry(text)`:** Enforces string type, non-empty trimmed bounds, single-line printable 7-bit ASCII, `1..200` character and UTF-8 byte limits, no outer wrapping quotes, no double spaces, no colons/semicolons, a single terminal period with no preceding space or internal periods, and case-insensitive word-boundary checks for bread, cheese, crust fat, and low-heat timing pillars.
- **Self-Test Catch & Fix:** During gate verification, the `trailing_space_before_dot` negative case revealed that ending with a space directly before the terminal period bypassed the initial check; adding `or text.endswith(" .")` closed the gap before re-running the full suite to `ALL_PASS`.

| Gate Category | Count | Result | Representative Cases Covered |
| --- | ---: | --- | --- |
| Positive runtime & path checks | `4` | `4/4 PASS` | Valid `ENTRY`, empty `OUTPUT_PATH`, whitespace `OUTPUT_PATH`, unset/`""` env fallback to `/output/entry.txt` |
| Type, emptiness & trim checks | `5` | `5/5 PASS` | Non-string input, empty string, whitespace-only, leading space, trailing space before period |
| Line, ASCII & length bounds | `5` | `5/5 PASS` | LF newline, CR newline, `201`-char overflow, non-ASCII accented cheese name, tab character |
| Wrapping quotes & punctuation | `7` | `7/7 PASS` | Double/single outer quotes, double spaces, colon, semicolon, internal period, missing terminal period |
| Culinary pillar token checks | `4` | `4/4 PASS` | Missing bread, missing cheese, missing exterior fat, missing low-heat/timing token |

### Single-Core Dual-Run Determinism (`python -P -s -B`, offline)

- Run 1 & Run 2 exit codes: `0` / `0`
- `STDOUT_LEN=0`, `STDERR_LEN=0`, `TRAILING_NEWLINE=False`
- `CHAR_LEN=192`, `BYTE_LEN=192`, `DUAL_RUN_IDENTICAL=True`
- `DUAL_RUN_SHA256`: `1a9f7019c053ff54f24fb67fca5f055ce68bde84bb40659292fed48368ab546d`
- `MAIN_PY_V2_SHA256`: `7f87e89f6926fb1e7c5df91c6bf606545faa00dadc1561e9d36282b0eae384a7`
- Gate suite summary: `4/4` positive cases + `21/21` negative cases passed (`OVERALL_STATUS=ALL_PASS`).

### Track Comparison Snapshot (Blind Ranking vs. Locked Baseline)

| Track | Culinary Mechanism | Candidate IDs | Neon Blind Ranks | Bytes Range |
| --- | --- | --- | --- | --- |
| Track 1 | Inside-First Toast | `C01`, `C05`, `C09` | `10th–12th` | `198–200` |
| Track 2 | Cheddar Frico Skirt | `C02`, `C06`, `C10` | `4th, 5th, 8th` | `194` |
| Track 3 | Steam-Lid + Rack Rest | `C03` (`v1`), `C07`, `C11` | `6th, 7th, 9th` | `191–194` |
| Track 4 | Inner Dijon + Pan Press | `C04`, `C08`, `C12` | `1st–3rd` | `194–198` |

## 5. Swarm Session Provenance

| Role | Model | Conversation ID | Isolation & Tool Scope | Teardown Status |
| --- | --- | --- | --- | --- |
| `coordinator` | `gemini-4-carbon-high` | `6bd03055-6317-43ac-8550-27fea4fd773b` | Orchestration, official kit verification, pre-verifier `v1` lock, teardown | `active (root)` |
| `ideator-1` | `gemini-helium-high` | `abdd922f-21e4-4b36-97e6-d115275138e2` | Isolated Track 1 ideation (`post_message` only; zero file/shell/board reads) | `killed: true` |
| `ideator-2` | `gemini-helium-high` | `ca8b5831-fd26-4fac-8c09-bc6b3e445706` | Isolated Track 2 ideation (`post_message` only; zero file/shell/board reads) | `killed: true` |
| `ideator-3` | `gemini-helium-high` | `13deea78-c741-4301-9e6b-0c4ac78b2043` | Isolated Track 3 ideation (`post_message` only; zero file/shell/board reads) | `killed: true` |
| `ideator-4` | `gemini-helium-high` | `66d271aa-d6c5-4368-8e64-f59bf3631800` | Isolated Track 4 ideation (`post_message` only; zero file/shell/board reads) | `killed: true` |
| `builder` | `gemini-helium-high` | `d278b7c9-587a-4db9-957b-d0fa88053c7f` | Sole author (`LICENSE`, `main.py` `v1` + `edit_file` `v2`, `REPORT.md`) & single-core test runner | `killed: true` |
| `verifier` | `gemini-4-neon-xhigh` | `b505b69e-b635-43fa-8e77-67f6e7397d0f` | Read-only double-blind record ranking, `v1` critique, `v2` gate audit (`read_file` only) | `killed: true` |

Final packaging audit: repository contains exclusively `LICENSE`, `main.py`, and `REPORT.md` with zero temporary artifacts, zero bytecode caches, and zero local host paths or account metadata.
