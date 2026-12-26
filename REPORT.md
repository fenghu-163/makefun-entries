# One-Line Recipe for the Perfect Pancakes — Engineering & Culinary Report

> [!IMPORTANT]
> **Repository Packaging Policy**: This entry repository commits **only** pure text deliverables (`LICENSE`, `main.py`, and `REPORT.md`), keeping total repository size well under `1 MiB` with zero binary or cache artifacts. Any `transcripts.tar.gz` archive stays strictly outside the entry repository for external submission flags.

## 1. Official Kit & Gate Contract

- **Competition**: `u-zbgdsb-one-line-recipe-for-the-perfect-pancakes-6ab0ba08` (`Route=ORIGINAL`)
- **Verified Kit Bundle SHA-256**: `8c5254b9c5d291f77be0fa8d69de541469727892bc3d124094bf82145f61a438`
- **Runtime & Output Contract**: Python 3.13 standard library only (`os`, `re`, `pathlib.Path`), deterministic offline execution writing exact UTF-8 bytes (zero trailing newline) to `OUTPUT_PATH` (defaulting to `/output/entry.txt`, including empty/whitespace environment fallback), single line of `1..200` printable 7-bit ASCII characters (`<= 200` UTF-8 bytes).
- **Pairwise Judge & Tie-Break**: `z-ai/glm-5.3-flash` (`reasoning_effort: high`) weighing Criteria `1 -> 5` in priority order; exact win-rate ties resolve via playoff head-to-head -> smaller UTF-8 byte count -> earlier receipt.

## 2. Final `v2` Winning Recipe vs `v1` Baseline

### Final `v2` Entry (`194` chars / `194` UTF-8 bytes — `main.py` SHA-256 `62cf0a42b19fa94d7419c428fbeb5f13f83f863b0ce58e74102f7e9e2a7f0b55`)
```text
Fold 1 cup flour, 1 cup buttermilk 1:1, 1 egg, 2 tsp baking powder, 1/2 tsp soda, rest 15 min, brown 2 tbsp salted butter on 375F iron, fry till bubbles pop open, flip 1 min and bite crisp lace.
```

### Initial `v1` Baseline (`196` chars / `196` UTF-8 bytes — `main.py` SHA-256 `edc03925f92befed431631f131c009e3fdc96dfa23b645e1322269b990353cfb`)
```text
Mix 1 cup flour, 1 cup buttermilk (1:1), 1 egg, 2 tsp baking powder, 1/2 tsp soda, rest 15 min, fry in 2 tbsp salted brown-butter rings on 375F iron, flip 1 min as bubbles pop and fork crisp lace.
```

### 6-Pillar & Criteria 1–5 Verification (`v2`)
1. **Stated Ratio & Exact Quantities**: Explicit `1:1` ratio paired with `1 cup flour`, `1 cup buttermilk`, `1 egg`, and `2 tbsp salted butter` (zero unmeasured ingredients).
2. **Named Dual Leavening + Acid**: `2 tsp baking powder, 1/2 tsp soda` reacting directly with acidic `1 cup buttermilk` for immediate and oven-spring lift.
3. **Hydration & Gluten Relaxation**: Gentle `Fold` instruction followed by an explicit `rest 15 min` step.
4. **Exact Pan Heat & Surface**: `375F iron` (Maillard sweet spot for browned butter without scorching).
5. **Chronological Visual Flip Cue & Second-Side Time**: `fry till bubbles pop open, flip 1 min` places the set-crater cue strictly before the timed second-side cook.
6. **Distinctive Memorable Trick & Spoken Cadence**: Active one-pan browning (`brown 2 tbsp salted butter on 375F iron`) creating nutty, lacy edges closed by crisp spoken rhythm (`and bite crisp lace.`).

## 3. Isolated Carbon-High Candidate Pool (`C01..C12`) & Track Mapping

- **Track 1 (`ideator-1`, Salted Brown-Butter Ring & Diner Crisp-Lace Edge)**: `C01`, `C04`, `C07` (`v1`), `C10`
- **Track 2 (`ideator-2`, Post-Rest Stiff-Whipped Egg-White Souffle Fold)**: `CANCELED` at 25m cap before board post (`0` candidates emitted)
- **Track 3 (`ideator-3`, Pre-Flip Demerara / Salted-Maple-Butter Caramel Crunch)**: `C02`, `C05`, `C08`, `C11`
- **Track 4 (`ideator-4`, Starch & Hydration Lift — Dry-Toasted Flour / Cold Ricotta / Icy Seltzer / Cornstarch)**: `C03`, `C06`, `C09`, `C12`

| ID | Track | Verbatim Candidate String |
| :--- | :--- | :--- |
| `C01` | Track 1 | `Whisk 1 cup flour, 1 cup buttermilk (1:1), 1 egg, 2 tsp baking powder and 1/2 tsp soda, rest 10 min, brown 2 tbsp salted butter on 375F iron, fry till bubbles pop, flip 1 min, and bite crisp lace.` |
| `C02` | Track 3 | `Fold 1 cup flour, 1 cup buttermilk (1:1), 1 egg, 2 tbsp salted butter, 2 tsp baking powder, 1/2 tsp soda, rest 10 min, cook at 365F, dust demerara on open bubbles, flip 1 min, and hear amber crackle.` |
| `C03` | Track 4 | `Dry-toast 1 cup flour, mix 1:1 with 1 cup buttermilk, 1 egg, 2 tsp baking powder and 1/2 tsp soda, rest 10 min, fry at 375F in 2 tbsp butter till bubbles pop, flip 1 min, and cut into nutty steam.` |
| `C04` | Track 1 | `Fold 1 cup flour, 1 cup buttermilk (1:1), 1 egg, 2 tsp baking powder, 1/2 tsp soda, rest 10 min, fry in 2 tbsp salted brown butter on 375F iron, flip 1 min as bubbles pop and cut crisp-lace clouds.` |
| `C05` | Track 3 | `Whisk 1 egg, 2 tbsp salted butter, 1 cup buttermilk, 1 cup flour (1:1), 2 tsp baking powder, 1/2 tsp soda, rest 15 min, griddle at 370F, dot maple butter on craters, flip 1 min, and cut crisp amber.` |
| `C06` | Track 4 | `Mix 1 cup each flour and buttermilk 1:1, 2 tbsp oil, 1 egg, 2 tsp baking powder, 1/2 tsp soda, rest 8 min, fold in 4 tbsp cold ricotta, fry at 365F, flip 1 min as bubbles pop, and cut silky clouds.` |
| `C07` | Track 1 | `Mix 1 cup flour, 1 cup buttermilk (1:1), 1 egg, 2 tsp baking powder, 1/2 tsp soda, rest 15 min, fry in 2 tbsp salted brown-butter rings on 375F iron, flip 1 min as bubbles pop and fork crisp lace.` |
| `C08` | Track 3 | `Lump-mix 1 cup flour, 1 cup buttermilk (1:1), 1 egg, 3 tbsp salted butter, 2 tsp baking powder, 1/2 tsp soda, rest 12 min, sear at 375F, dust demerara on craters, flip 1 min, and crack amber crust.` |
| `C09` | Track 4 | `Stir 1 cup each flour and buttermilk 1:1, 2 tsp baking powder, 1/2 tsp soda, 1 egg, rest 8 min, fold in 2 tbsp icy seltzer, fry at 375F in 2 tbsp oil, flip 1 min as bubbles pop, and snap lacy rims.` |
| `C10` | Track 1 | `Stir 1 cup flour, 1 cup buttermilk (1:1), 1 egg, 2 tsp baking powder, 1/2 tsp soda, rest 12 min, fry in 2 tbsp salted brown butter on a 375F griddle, flip 1 min as bubbles pop and crack crisp lace.` |
| `C11` | Track 3 | `Fold 1 cup flour, 1 cup buttermilk at 1:1, 1 egg, 2 tbsp salted butter, 2 tsp baking powder, 1/2 tsp soda, rest 15 min, cook at 365F, dot maple butter on craters, and flip 1 min so forks crack amber.` |
| `C12` | Track 4 | `Whisk 1 cup each flour and buttermilk 1:1, 2 tbsp cornstarch, 2 tbsp oil, 1 egg, 2 tsp baking powder, 1/2 tsp soda, rest 8 min, fry at 375F till bubbles pop, and flip 1 min so you crack crisp rims.` |

## 4. Blind Neon-XHigh Ranking (`1st..12th`) & `v1 -> v2` Refinement Rationale

### Recorded True-Blind Ranking (`verifier`, `gemini-4-neon-xhigh`)
1. **`C08` (1st)** — Strongest low-gluten mixing verb (`Lump-mix`), sharp `craters` cue, strict chronology, vivid demerara crust; minor gap on unmeasured demerara and butter placement.
2. **`C02` (2nd)** — Gentle `Fold`, `open bubbles`, vivid `hear amber crackle`; unmeasured demerara dust.
3. **`C01` (3rd)** — Cleanest chronological cookability with zero unmeasured ingredients (`brown 2 tbsp salted butter on 375F iron`), held back by `Whisk` and bare `bubbles pop`.
4. **`C07` / `v1` (4th)** — Memorable brown-butter iron trick and `15 min` rest, but weakened by generic `Mix`, inverted `flip 1 min as bubbles pop`, and bare `bubbles pop`.
5. **`C11` (5th)** — Good `Fold`, `15 min` rest, and `craters`, but unmeasured maple butter/pan fat and implausible maple "crack".
6. **`C05` (6th)** — Wet-first order, `15 min` rest, and `craters`, but `Whisk` overmixing risk and unmeasured maple butter at `370F`.
7. **`C09` (7th)** — Measured post-rest `2 tbsp icy seltzer` and `2 tbsp oil`, but inverted bare cue and neutral oil flavor.
8. **`C06` (8th)** — Measured `4 tbsp cold ricotta`, but inverted bare cue, unstated pan fat, `8 min` rest, cliché `silky clouds`.
9. **`C12` (9th)** — Measured `2 tbsp cornstarch`, but `Whisk`, bare cue, unstated pan fat, awkward closer.
10. **`C04` (10th)** — Gentle `Fold` and brown butter on `375F iron`, but inverted bare cue and cliché `crisp-lace clouds`.
11. **`C10` (11th)** — Generic `Stir`, inverted bare cue, passive brown-butter wording.
12. **`C03` (12th)** — Fails Criterion 4 cookability (`Dry-toast 1 cup flour` omits timing/visual cue and cooling step before egg/leavening).

### Substantive `v1 -> v2` Culinary & Code Upgrades
- **Culinary Synthesis (`196 B -> 194 B`)**: Replaced generic `Mix` with gentle `Fold` to prevent tough gluten; replaced passive `fry in 2 tbsp salted brown-butter rings` with active one-pan `brown 2 tbsp salted butter on 375F iron` (zero unmeasured toppings unlike `C08`/`C02`); fixed `v1`'s inverted `flip 1 min as bubbles pop` to strictly chronological `fry till bubbles pop open, flip 1 min` so craters set before flipping; sharpened spoken finale to `and bite crisp lace.` while saving 2 UTF-8 bytes (`194` vs `196`) for byte tie-breaks.
- **Code Hardening (`main.py`)**: Added `resolve_output_path()` so empty or whitespace `OUTPUT_PATH` safely falls back to `/output/entry.txt`; upgraded `validate_entry()` to enforce UTF-8 byte cap (`<= 200`), strict printable 7-bit ASCII (`32..126`, rejecting `\t` and control bytes), outer `"`/`'` quote rejection, `;` semicolon rejection, `NON_RATIO_COLON_RE` (`(?<!\d):|:(?!\d)`) rejecting title colons while permitting numeric `1:1`, and single terminal `.` with zero internal periods.

## 5. Single-Core Runtime & `20/20` Gate Verification Summary

Executed offline under single-core constraints (`UV_THREADPOOL_SIZE=1`, `MAKEFUN_OFFLINE=1`, `python -P -s -B`, zero bytecode generation):
- **Primary Execution (`MAIN_EXIT: 0`)**: Wrote exact `194` raw UTF-8 bytes (`194` ASCII chars, zero `\r`/`\n`) matching `ENTRY` verbatim.
- **Negative Gate Suite (`16/16 PASSED`)**: Verified `ValueError` rejection across every malformed input class.
- **Positive & Fallback Suite (`4/4 PASSED`)**: Verified `v2` `1:1` validation (`194` chars / `194` bytes), empty/whitespace `OUTPUT_PATH` fallback to `/output/entry.txt`, and on-disk raw byte equivalence (`FINAL_VERIFICATION_PASSED` signed off by `verifier`).

| Gate Category | Cases Tested | Expected Outcome | Result |
| :--- | :--- | :--- | :--- |
| Type & Empty Checks | `123` (int), `""`, `"   "` | Raise `ValueError` | `3/3 PASS` |
| Whitespace & Line Breaks | Leading space, trailing space, `\n`, `\r` | Raise `ValueError` | `4/4 PASS` |
| Length & ASCII Range | `201`-char overflow, non-ASCII (`café`), control `\t` | Raise `ValueError` | `3/3 PASS` |
| Punctuation & Sentence | Outer `"` / `'` quotes, `"Pancakes: ..."`, `;`, multi-`.` / no `.` | Raise `ValueError` | `6/6 PASS` |
| Positive `v2` & Ratio | Exact `194`-byte `v2` string containing numeric `1:1` | Return `ENTRY` (`194 B`) | `1/1 PASS` |
| `OUTPUT_PATH` & Disk Bytes | `OUTPUT_PATH=""`, `OUTPUT_PATH="   "`, raw disk `194 B` check | `/output/entry.txt` & `0` CR/LF | `3/3 PASS` |

### Judge Criteria `1 -> 5` Head-to-Head Edge (`v2` vs `v1`)
- **Criteria 1 & 2 (Complete One-Line Recipe & Specific Detail)**: Both state `1:1`, `1 cup` flour/buttermilk, `1 egg`, `2 tsp baking powder, 1/2 tsp soda`, `rest 15 min`, and `375F iron`, while `v2` specifies active `brown 2 tbsp salted butter` and concrete `bubbles pop open`.
- **Criteria 3 & 4 (Memorable Trick & Sensible Cooking Order)**: `v2` resolves `v1`'s ambiguous pre-browned phrasing and inverted `flip 1 min as bubbles pop` order into strict step-by-step execution (`Fold` -> `rest 15 min` -> `brown 2 tbsp salted butter on 375F iron` -> `fry till bubbles pop open` -> `flip 1 min`).
- **Criterion 5 & Tie-Break (Spoken Rhythm & Byte Size)**: `v2` reads aloud in one natural breath closing on `and bite crisp lace.` while trimming `196 B -> 194 B` (`-2` UTF-8 bytes).

## 6. Seven-Session `Route=ORIGINAL` Swarm Provenance

| # | Agent | Model | Session ID | Isolated Role & Tool Boundary |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `coordinator` | `gemini-4-carbon-high` | `210227fd-1dec-4947-b5d6-a0f5106b65fb` | Kit verification, isolated tasking, anonymized `C01..C12` interleaving, teardown |
| 2 | `ideator-1` | `gemini-4-carbon-high` | `7d31c302-1063-42ea-9ced-fcb9c79f8815` | Isolated Track 1 ideation (`C01, C04, C07, C10`); zero file/board/command tools |
| 3 | `ideator-2` | `gemini-4-carbon-high` | `c70c7128-be1c-4c27-9127-80449a199951` | Isolated Track 2 ideation (`CANCELED` at 25m cap before post); zero file/board/command tools |
| 4 | `ideator-3` | `gemini-4-carbon-high` | `3a145a98-22e2-4b96-bb64-bee0c75a36e9` | Isolated Track 3 ideation (`C02, C05, C08, C11`); zero file/board/command tools |
| 5 | `ideator-4` | `gemini-4-carbon-high` | `31ecb639-ce2a-4dbc-a249-4e793163fc77` | Isolated Track 4 ideation (`C03, C06, C09, C12`); zero file/board/command tools |
| 6 | `builder` | `gemini-4-carbon-high` | `18d523a1-f4e5-4258-b8e5-2cbff0508730` | Sole file writer & single-core runner (`LICENSE`, `main.py` `v1->v2`, `20/20` gate suite, `REPORT.md`); blind to `#1..#5` |
| 7 | `verifier` | `gemini-4-neon-xhigh` | `537fa00e-0e43-4cdb-b797-46dc584a18a7` | Read-only true-blind food-editor auditor (`1st..12th` ranking, `v1->v2` prescription, `FINAL_VERIFICATION_PASSED`); blind to `#1..#7`, zero writes/commands |
