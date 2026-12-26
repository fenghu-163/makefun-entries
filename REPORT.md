# Battery at 12 Percent: The Funniest One-Line Excuse — Build & Verification Report

> [!IMPORTANT]
> Repository Hygiene: This entry repository tracks strictly three files — `LICENSE`, `main.py`, and `REPORT.md` (total size `<< 1 MiB`), with zero `__pycache__`, archives, `.git`, or scratch artifacts. Any archived session record (`transcripts.tar.gz`) remains strictly outside the entry repository.

## (a) Official Kit & Gate Contract

| Field | Contract Value |
| --- | --- |
| Competition slug | `u-anhtan7d123-battery-at-12-percent-the-funniest-one-2b8fbd1d` |
| Official `bundle_sha256` | `2ef302b6ec51540dba26f17ccfe22fe9b162d1480ec7f84e2c5ea99eb5890923` |
| Runtime contract | `program/v1`, Python 3.13 stdlib only, `python3 -P -s /bot/main.py` |
| Output destination | `OUTPUT_PATH` environment variable; defaults to `/output/entry.txt` |
| Output format gate | `1..140` UTF-8 chars, single line, printable 7-bit ASCII, no trailing newline |
| Judge model / effort | `z-ai/glm-5.3-flash` / `superbot` (`reasoning_effort: high`) |
| Tie-break order | Playoff head-to-head -> smaller UTF-8 byte size -> earlier receipt |

Official judge criteria (ordered most important first):
1. **On-subject**: Funny one-line excuse a phone battery gave for dying at `12%`.
2. **Wit**: Clever, unexpected angle on why the battery quit rather than a stock joke.
3. **Punchiness**: Fast turn where the last word does the work with no run-up.
4. **Voice**: Sounds like the battery itself — smug, pleading, or sly.
5. **Freshness**: Twist feels new rather than recycled internet copy.

## (b) Final `v2` Excuse vs. `v1` Baseline & 3-Pillar Excuse Craft Analysis

| Revision | Exact Output Line | Chars / Bytes | `main.py` SHA-256 | Entry Output SHA-256 |
| --- | --- | --- | --- | --- |
| `v1` (`C09`) | `I played dead at 12% on the parking app; the meter maid pays me 12% per ticket, so please don't fight the fine.` | `111` / `111` | `e5bc4defed0fe87dd7cad4799d155c2c2adde099bbcee02e039f8e42b552eb9f` | `17aa3250aa58b1ba2767d671c15e6cc3948e4f21a4320175659e21eea32a1ad3` |
| **`v2` (Final)** | **`I played dead at 12% on the parking app; the meter maid bought me off for 12% of your fine.`** | **`91` / `91`** | **`7fe5162ae5f0e1b80dc4727a89538e3c574762886f1370fd42a8338eb32969b7`** | **`d7d424ed0ec782148009d589b442c57467e6d4f6fa2c51b497411e60c817c075`** |

`v2` delta vs. `v1`: `-20` UTF-8 bytes (`91` vs. `111`), same parking-app/meter-maid premise locked, zero trailing newline, 100% printable 7-bit ASCII (`32..126`).

3-Pillar Excuse Craft compliance on `v2`:
1. **Deliberate Mischief by the Culprit**: First-person confession (`I played dead at 12%`) paired with crooked-accomplice framing (`bought me off`) gives the battery an active, shameless persona rather than a passive hardware complaint.
2. **Excuse Circled Back**: The second clause boomerangs directly onto the opening `12%` blackout — the staged `12%` dive is explicitly paid for by `12% of your fine`, unifying the battery percentage and the bribe percentage into one causal joke.
3. **Final Beat Lands on a Single Real Cost (`MONEY`)**: The literal last word is `fine` — one concrete everyday monetary cost with zero trailing filler and no competing second cost.

## (c) 4-Track Isolated `Route=HELIUM` Ideation Pool (`C01..C12`) & Recorded Gemini Neon (XHigh) Double-Blind Judgement

The `v1` baseline (`C09`) was selected by `coordinator` **prior** to spawning `verifier`. The `verifier` (`gemini-4-neon-xhigh`) committed its `1st..12th` double-blind ranking strictly before reading `main.py` solely for experiment pairing and quality diagnosis — never to pick or swap the submission premise.

| ID | Source | Track | Chars | Neon Rank | Verbatim Candidate Line | Rationale Summary |
| --- | --- | --- | --- | --- | --- | --- |
| `C01` | `ideator-1` `#1` | `MONEY` | `101` | `1st` | I faked death at 12% right on the delivery app; if 12% is your idea of generous, I kept it as my tip. | Locks `12%` to delivery tip; tight snap on `tip`. |
| `C02` | `ideator-2` `#1` | `TIME` | `103` | `11th` | I quit at 12% to run my clock, not your alarm, keeping that 12% awake just to watch you sprint in late. | Retains callback and `late`, but clunky opening. |
| `C03` | `ideator-3` `#1` | `SPACE` | `100` | `10th` | I faked death at 12% before your badge scanned, saving my power so you'd donate yours to the stairs. | Drops `12%` callback; softer `stairs` cost. |
| `C04` | `ideator-4` `#1` | `SLEEP` | `104` | `6th` | I played dead at 12% to honor my circadian rhythm, then spent that 12% snoring right through your alarm. | Fun wellness parody; `alarm` straddles sleep/time. |
| `C05` | `ideator-1` `#2` | `MONEY` | `112` | `4th` | I bailed at 12% right before you hit Book Ride; if apps hike rates on low supply, watch my 12% double your fare. | Clever surge satire; longest line (`112B`). |
| `C06` | `ideator-2` `#2` | `TIME` | `102` | `5th` | Sorry I punched out at 12%; after powering 88% of your stalling, I rolled that 12% into your overtime. | Crisp `88%/12%` math; slightly abstract turn. |
| `C07` | `ideator-3` `#2` | `SPACE` | `101` | `9th` | I played dead at 12% to stay warm in your pocket, freezing your door app so you'd crash in the lobby. | Nice wordplay; drops `12%` callback, softer `lobby`. |
| `C08` | `ideator-4` `#2` | `SLEEP` | `108` | `7th` | I shut down at 12% for your sleep hygiene, hoarding that quiet 12% so nothing could drown out your insomnia. | Sharp inversion; wordy middle clause. |
| **`C09`** | **`ideator-1` `#3`** | **`MONEY`** | **`111`** | **`2nd`** | **I played dead at 12% on the parking app; the meter maid pays me 12% per ticket, so please don't fight the fine.** | **`v1` pick; original kickback premise, minor end padding.** |
| `C10` | `ideator-2` `#3` | `TIME` | `106` | `8th` | I played dead at 12% by your boarding gate since you looked rushed, saving that 12% to gift you a layover. | Sly gate voice; loose causal logic and extra setup. |
| `C11` | `ideator-3` `#3` | `SPACE` | `103` | `12th` | I blacked out at 12% before your left turn, sparing myself the drain of rerouting your next six blocks. | Familiar GPS trope; no `12%` callback, flat `blocks`. |
| `C12` | `ideator-4` `#3` | `SLEEP` | `106` | `3rd` | I dropped dead at 12% because I hate sleeping alone, saving that 12% just to blink red and keep you awake. | Hardware-true blinking red twist landing on `awake`. |

## (d) Substantive `v1 -> v2` Refinement & Dual-Run Single-Core Determinism Verification

Comedy and byte-economy upgrades applied strictly within `C09`'s premise:
- **Removed spoiler & double payoff**: Cut `per ticket` (which telegraphed `fine` five words early) and dropped the pleading tail (`so please don't fight the fine.`), collapsing two competing beats into one single-breath punchline.
- **Tightened `12%` boomerang verb**: Replaced flatter `pays me 12% per ticket` with noir-crooked `bought me off for 12% of your fine`, fusing the staged `12%` blackout and bribe commission directly onto `fine`.
- **Tie-break advantage**: Trimmed `20` UTF-8 bytes (`111` -> `91`), out-sizing every peer in the `100..112` byte `C01..C12` pool.

Hardening added to `main.py` (stdlib `os`, `re`, `pathlib.Path` only):
1. `validate_entry(line)` enforces non-`str` rejection.
2. Rejects empty `""` or whitespace-only strings.
3. Rejects leading or trailing whitespace (`line != line.strip()`).
4. Enforces printable 7-bit ASCII (`32 <= ord(ch) <= 126`), blocking CR/LF/tab/control/non-ASCII chars.
5. Checks character count `1..140`.
6. Checks UTF-8 byte length `1..140`.
7. Rejects outer wrapping single or double quotes (`'`, `"`).
8. Requires explicit `12%` or `12 percent` phrase via `(?<!\d)12(?:%| percent\b)` (case-insensitive), blocking `112%`/`120%` false matches.
9. `resolve_output_path()` normalizes unset, `""`, and whitespace-only `OUTPUT_PATH` to `/output/entry.txt`.

Single-core verification results (`MAKEFUN_OFFLINE=1`, `OMP_NUM_THREADS=1`, `UV_THREADPOOL_SIZE=1`, `python -P -s -B`):

| Check | Result |
| --- | --- |
| Dual-run determinism (`_verify1`, `_verify2` vs. `_v2`) | PASS — `exit_code = 0`, `0` stdout bytes, `0` stderr bytes, identical SHA-256 `d7d424ed...` |
| Format & length gate | PASS — `91` chars / `91` UTF-8 bytes, printable 7-bit ASCII, single line, no trailing newline |
| `resolve_output_path()` fallback | PASS — `/output/entry.txt` for unset, `""`, and `"   "` (no write outside test dir) |
| `validate_entry()` negative unit suite | PASS — `20/20` invalid cases raised `ValueError` (`None`, `int`, blanks, pads, CR/LF/tab, `>140`, quotes, non-ASCII, missing `12%`, `112%`) |
| `validate_entry()` positive unit suite | PASS — `ENTRY` and `"12 percent"` phrasing accepted |
| Entry repository cleanliness | PASS — strictly `LICENSE`, `main.py`, `REPORT.md` (zero `__pycache__` or extra files) |

## (e) Swarm Session Provenance

| Member | Role | Applied Model | `conversation_id` | Tool / Isolation Scope | Teardown Policy |
| --- | --- | --- | --- | --- | --- |
| `coordinator` | Coordinator & `v1` selector | `gemini-4-carbon-high` (Gemini Carbon (High)) | `5f5ae3b7-4342-4b52-b5c4-a2548b0d5feb` | Kit contract read, orchestration, `v1` selection, teardown | Coordinator (`active -> complete`) |
| `ideator-1` | Isolated Ideator (Track 1: `MONEY`) | `gemini-helium-high` (Gemini Helium (High)) | `bf59b5c2-e3ff-440f-affd-e751c611e562` | Zero file/cmd/board reads; 1 post (`C01, C05, C09`) | `killed: true` |
| `ideator-2` | Isolated Ideator (Track 2: `TIME`) | `gemini-helium-high` (Gemini Helium (High)) | `018557db-c349-440c-a1b2-f19f3a666dba` | Zero file/cmd/board reads; 1 post (`C02, C06, C10`) | `killed: true` |
| `ideator-3` | Isolated Ideator (Track 3: `SPACE`) | `gemini-helium-high` (Gemini Helium (High)) | `2c1bd19e-da16-4e4a-b721-f1b36c269ea5` | Zero file/cmd/board reads; 1 post (`C03, C07, C11`) | `killed: true` |
| `ideator-4` | Isolated Ideator (Track 4: `SLEEP`) | `gemini-helium-high` (Gemini Helium (High)) | `102afe44-e5fb-441c-8dfd-5f94bd029332` | Zero file/cmd/board reads; 1 post (`C04, C08, C12`) | `killed: true` |
| `builder` | Sole Repository Author (`v1 -> v2` + docs) | `gemini-helium-high` (Gemini Helium (High)) | `5322cd4b-3282-4e41-a1a3-b04a2cf4e653` | Sole writer of `LICENSE`, `main.py`, `REPORT.md`; single-core tests | `killed: true` |
| `verifier` | Double-Blind Judge & Gate Verifier | `gemini-4-neon-xhigh` (Gemini Neon (XHigh)) | `8244c81c-97d0-4eb3-9b76-d42505d8907c` | Blind to `#1..#7` & `v1` during ranking; read-only editor & dual-run verifier | `killed: true` |

All swarm work ran strictly locally and offline without external posting, network calls, or external delegation.
