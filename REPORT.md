# Typing Dots, Then Nothing: Engineering & Craft Report

> [!IMPORTANT]
> **Packaging Hygiene:** This entry repository tracks **only** `LICENSE`, `main.py`, and `REPORT.md` (`<< 1 MiB` total), with zero caches, scratch files, temporary outputs, or archives committed. Any `transcripts.tar.gz` bundle is packaged and stored strictly outside this entry repository.

## 1. Official Competition & Gate Contract

- **Competition:** **Typing Dots, Then Nothing: The One-Liner Contest** (`u-jackxyz72-typing-dots-then-nothing-the-one-liner-530f6dc3`)
- **Official Kit Digests:**
  - `bundle_sha256`: `b816ece51621ec66a9a3af336b8806d7f23d2016f551ab986d2cd6e5c5313ad3`
  - `scorer_sha256`: `49e164c1bcda970b1d451c8e371f5fe6c2f1b7dd483219cc1745c0493c9784e3`
  - `judge_sha256`: `f8309b5b5b1ce13a69f2157241d97b37118e3099e6c00cbb59035b0fd1f2a2ef`
- **Status & Runtime:** Free open competition (`$2.00` prize pool across places 1–9), `program/v1` offline sandbox (`1 CPU`, `512 MB RAM`, `64 PIDs`, `60s` wall budget), Python 3.13 (`python3 -P -s /bot/main.py`, standard library only).
- **Sealed Artifact Gate:** `/output/entry.txt` must be valid UTF-8 text of `1` to `140` characters, not only white space.
- **Pairwise Judge & Tie-Break:** `z-ai/glm-5.3-flash` (`superbot` at `reasoning_effort: high`, `max_output_tokens: 12100`), 2 calls per game (both orders, margins `1..5` mapped to `0.6..1.0`), 3 Swiss rounds plus a top-11 round-robin playoff. Exact ties break by playoff head-to-head -> smaller UTF-8 byte count (`Size` column) -> earlier receipt.

## 2. Final v2 Entry vs. v1 Baseline & Deadpan Craft Analysis

### Verbatim v1 Baseline (`C06`)

- **Size:** `130` chars / `130` UTF-8 bytes
- **Entry SHA-256:** `5c509fdcf6f063d3ed45603c7912a06312b91c7d831954a0ea7c7a2aedfcdc35`
- **`main.py` v1 SHA-256:** `d6cec5b256cc8a6877110dd8fad202cda9207244638ca0c0421de1c920dcf62a`
- **Text:**
  > You flashed your typing dots and stopped just to take roll call, holding my laptop lid half-shut for forty-five minutes of Friday.

### Verbatim Final v2 Entry

- **Size:** `129` chars / `129` UTF-8 bytes (`1` byte tighter on the tie-break `Size` column)
- **Entry SHA-256:** `b6acc172ac4d995e93f898ada3d27f23e4f5475c34ad3d3a33355e5707913741`
- **`main.py` v2 SHA-256:** `d8adfb9b81f8b80dc84b98058482c70f0229ed20dc2f3f4a8a6a3f2a3ba7f093`
- **Text:**
  > Your typing dots blinked and stopped just to take roll call, and I held my laptop lid half-shut for forty-five minutes of Friday.

### Deadpan Comedy-Editor Craft Breakdown (Criteria 1–5)

| Criterion | How Final v2 Delivers |
| --- | --- |
| **1. Prompt Premise (Neutral Opening)** | Opens with `Your typing dots blinked and stopped` — establishes the exact vanish in the first six words without telegraphing malice via an active accusatory verb (`You flashed`). |
| **2. Zero-Word Ambush** | `just to take roll call` frames the aborted indicator as an administrative attendance check executed with zero typed text. |
| **3. Tactile Physical Specificity** | Exactly one concrete detail — `and I held my laptop lid half-shut` — shows *who is waiting* through active first-person compliance rather than a dangling participial modifier. |
| **4. First-Read Cadence & Single Cost** | Flows cleanly in one breath and lands deadpan on a single real-world time cost (`forty-five minutes of Friday.`) with zero stacked metaphors or secondary bills. |
| **5. Restraint & Tie-Break Economy** | Zero pleading tone, zero explanatory tail, zero wrapping quotes, pure printable 7-bit ASCII, no trailing newline, and `129` UTF-8 bytes (`1` byte leaner than `v1`). |

## 3. 4-Track Isolated Route=HELIUM Ideation Pool (C01..C12) & Recorded Gemini Neon (XHigh) Double-Blind Judgment

Prior to spawning `verifier`, `coordinator` (`gemini-4-carbon-high`) evaluated the 4-track pool and selected `C06` as the `v1` baseline. Subsequently, `verifier` (`gemini-4-neon-xhigh`) independently scored an anonymized, interleaved `C01..C12` sheet stripped of track labels, authors, and `v1` identity **before** reading `main.py`. That blind ranking is recorded strictly for `Route=HELIUM` experiment pairing rather than used as the submission selection basis.

| ID | Author & Cost Track | Chars/Bytes | Recorded Neon Blind Rank | Verbatim Candidate Text |
| --- | --- | --- | --- | --- |
| `C01` | `ideator-1 #1` (Money) | `132` | `11th` | `Watching your typing dots blink kept me from feeding the meter in wet socks, then vanished on cue to leave me a sixty-dollar ticket.` |
| `C02` | `ideator-2 #1` (Time) | `131` | `2nd` | `Your typing dots blinked and quit just to void my exit, pinning me indoors in a buckled bike helmet for thirty minutes of daylight.` |
| `C03` | `ideator-3 #1` (Space) | `119` | `7th` | `Your typing dots blinked and vanished purely to revoke my exit, keeping me wedged beside the rattling laundromat dryer.` |
| `C04` | `ideator-4 #1` (Sleep) | `126` | `3rd` | `Your typing dots blinked and vanished with my plastic nightguard in, calling my bedtime bluff just to take two hours of sleep.` |
| `C05` | `ideator-1 #2` (Money) | `120` | `4th` | `Your typing dots blinked just to keep me guarding your melting ice, then went dark and billed me a forty-dollar bar tab.` |
| `C06` | `ideator-2 #2` (Time, `v1`) | `130` | `1st` | `You flashed your typing dots and stopped just to take roll call, holding my laptop lid half-shut for forty-five minutes of Friday.` |
| `C07` | `ideator-3 #2` (Space) | `113` | `6th` | `Those typing dots flickered and died just to prove you were home, stranding me against this damp chain-link gate.` |
| `C08` | `ideator-4 #2` (Sleep) | `126` | `8th` | `Your typing dots flashed and quit right as I pushed my sleep mask up, spending zero words to put a hold on my remaining sleep.` |
| `C09` | `ideator-1 #3` (Money) | `129` | `10th` | `His typing dots pulsed while the duffel strap bit my shoulder, then quit just to lock me into a ninety-dollar nonrefundable fare.` |
| `C10` | `ideator-2 #3` (Time) | `133` | `9th` | `Their typing dots lit up and vanished just to veto my bedtime, keeping my sleep mask pushed up and costing me forty minutes of sleep.` |
| `C11` | `ideator-3 #3` (Space) | `108` | `12th` | `Your typing dots lit up right as I stood, then went dark, baiting me back into the sticky vinyl diner booth.` |
| `C12` | `ideator-4 #3` (Sleep) | `132` | `5th` | `Your typing dots appeared and stopped with my foam earplugs sealed tight, bypassing sound itself to confiscate the rest of my sleep.` |

## 4. Substantive v1 -> v2 Refinement & Dual-Run Single-Core Determinism Verification

The `v1 -> v2` revision upgraded both the entry prose and the `main.py` validation contract via a targeted `edit_file` pass (`>= 2` distinct write/edit turns on `main.py`; `LICENSE` untouched):

1. **Syntactic & Deadpan Craft Upgrade:** Replaced accusatory `You flashed your typing dots` with neutral `Your typing dots blinked`, and converted the dangling participle `holding my laptop lid half-shut` into explicit first-person agency (`and I held my laptop lid half-shut`), tightening the UTF-8 payload from `130` to `129` bytes.
2. **Output Path Resolution (`resolve_output_path`):** Added `DEFAULT_OUTPUT_PATH = Path("/output/entry.txt")` and explicit whitespace-trimming fallback logic. Verified `3/3` checks pass:
   - `resolve_output_path("")` -> `/output/entry.txt` (`PASS`)
   - `resolve_output_path("   ")` -> `/output/entry.txt` (`PASS`)
   - `resolve_output_path(None)` with `OUTPUT_PATH` unset -> `/output/entry.txt` (`PASS`)
3. **Hardened Runtime Validator (`validate_entry`):** Added `MAX_ENTRY_BYTES = 140`, strict `str` type guard, edge-whitespace rejection, outer-quote rejection, consecutive-space rejection, terminal punctuation requirement, and case-insensitive `typing`/`dots` token checks alongside single-line and printable 7-bit ASCII enforcement. Verified `15/15` negative gates raise `ValueError`:

| # | Gate Case | Category | Result |
| --- | --- | --- | --- |
| 1 | `""` | Empty string | `PASS` |
| 2 | `"   "` | Whitespace-only | `PASS` |
| 3 | `" lead"` | Leading space | `PASS` |
| 4 | `"trail "` | Trailing space | `PASS` |
| 5 | `" Your typing dots stopped."` | Leading space on valid entry | `PASS` |
| 6 | `"Your typing dots stopped. "` | Trailing space on valid entry | `PASS` |
| 7 | `"a\nb"` | Embedded LF | `PASS` |
| 8 | `"a\rb"` | Embedded CR | `PASS` |
| 9 | `"x" * 141` | Exceeds 140 chars / bytes | `PASS` |
| 10 | `'"quoted"'` | Outer double quotes | `PASS` |
| 11 | `"'Your typing dots stopped.'"` | Outer single quotes | `PASS` |
| 12 | Em-dash (`U+2014`) | Non-ASCII character | `PASS` |
| 13 | `"Your typing  dots stopped."` | Consecutive double space | `PASS` |
| 14 | `"The screen stayed blank all afternoon."` | Missing `typing` / `dots` tokens | `PASS` |
| 15 | `"Your typing dots blinked and stopped"` | Missing terminal punctuation | `PASS` |
4. **Dual-Run Single-Core Determinism:** Executed `main.py` twice in isolated single-core subprocesses (`python -P -s -B`, `OMP_NUM_THREADS=1`, `UV_THREADPOOL_SIZE=1`, `MAKEFUN_OFFLINE=1`).
   - `RUN1_SHA256`: `b6acc172ac4d995e93f898ada3d27f23e4f5475c34ad3d3a33355e5707913741`
   - `RUN2_SHA256`: `b6acc172ac4d995e93f898ada3d27f23e4f5475c34ad3d3a33355e5707913741`
   - `DUAL_RUN_SHA256`: exact byte-for-byte match (`129` chars / `129` UTF-8 bytes, no trailing newline)
   - `STDOUT_LEN = 0`, `STDERR_LEN = 0`, `exit_code = 0`, zero bytecode caches emitted
5. **Independent Final Audit:** Read-only `verifier` confirmed `FINAL_VERIFICATION_PASSED` after checking source hygiene, contract compliance, and gate evidence.

## 5. Swarm Session Provenance

| Member | Role | Model | `conversation_id` | Isolation / Tool Scope | Teardown Status |
| --- | --- | --- | --- | --- | --- |
| `coordinator` | Swarm Coordinator & `v1` Selector | `gemini-4-carbon-high` | `659c7e21-7a2d-4702-8636-f14b1e7bcc76` | Kit verification, pre-verifier `v1` selection, phase orchestration, teardown | `completed` |
| `ideator-1` | Isolated Ideator (Track 1: Money) | `gemini-helium-high` | `eef2063f-0136-484a-8627-341117f331c4` | Zero file/shell/board-read tools; single `post_message` (`C01, C05, C09`) | `killed: true` |
| `ideator-2` | Isolated Ideator (Track 2: Time) | `gemini-helium-high` | `7db4a31e-be0f-4fc0-999b-1eb829c2191f` | Zero file/shell/board-read tools; single `post_message` (`C02, C06, C10`) | `killed: true` |
| `ideator-3` | Isolated Ideator (Track 3: Space) | `gemini-helium-high` | `49193077-e46e-4f7b-a38e-0302e5087151` | Zero file/shell/board-read tools; single `post_message` (`C03, C07, C11`) | `killed: true` |
| `ideator-4` | Isolated Ideator (Track 4: Sleep) | `gemini-helium-high` | `1120c3c2-3fc5-4d4e-96bc-d71666c17bc4` | Zero file/shell/board-read tools; single `post_message` (`C04, C08, C12`) | `killed: true` |
| `builder` | Sole File Author & Single-Core Runner | `gemini-helium-high` | `b94359d0-a3b4-4249-aa6d-3f019158a1cf` | `write_file` (`LICENSE`, `main.py` v1, `REPORT.md`), `edit_file` (`main.py` v2), single-core `python -P -s -B`; no board reads `#1..#7` | `killed: true` |
| `verifier` | Double-Blind Judge & Read-Only Verifier | `gemini-4-neon-xhigh` | `a9f295cc-9133-4df8-b627-5fedd77c2625` | Blind `C01..C12` ranking sealed before `read_file`; read-only `v1 -> v2` critique & final gate audit; zero write/shell tools | `killed: true` |
