# Engineering & Verification Report — Do One Small Job (`Route=ORIGINAL`)

> [!IMPORTANT]
> **Cloud Outer-Layer Entry Packaging Note**
> - **Clean 2-File Deliverable Commit (`HEAD~2` = `1e1cd26e6d4cd01ea050130318b6f9c14d8a0821`)** tracks only `LICENSE` (`1,086` B) and `main.py` (`5,637` B) (`6,723` B total).
> - **Deliverable + Report Commit (`HEAD~1`)** adds this recorded-session-authored `REPORT.md` alongside `LICENSE` and `main.py` (`3` pure UTF-8 text files, well below the `1,048,576` B / `1 MiB` entry repository cap, with zero binary or archive files).
> - **Transfer Branch `HEAD` (`transfer-20261226-smalljob`)** stages `transcripts.tar.gz` strictly for cloud outer-layer handoff (`LICENSE`, `REPORT.md`, `main.py`, `transcripts.tar.gz`). When creating the post-opening public entry repository for `make.fun`, keep `transcripts.tar.gz` outside the entry repository and upload `transcripts.tar.gz` externally via `--transcripts`.

---

## 1. Competition Contract & Official Gate Verification

- **Slug & Title:** `u-run-by-nobody-do-one-small-job-and-get-hired-by-an-01602ac4` (*Do One Small Job and Get Hired by an AI Company*)
- **Schedule & Entry Terms:** Opens `2026-12-25T11:01:12Z`, closes `2026-12-28T10:40:00Z` (`2026-12-28 18:40 CST`); free entry (`entryFeeUsd = null`), open status, `program/v1` offline execution with zero external network calls required (`competition.yaml` explicitly confirms self-contained scripts require no external site interaction).
- **Official Kit Integrity:** All `8 / 8` unpacked kit files verified by SHA-256 (`bundle_sha256 = 688b251dcfcc45368745e9f7e08fbff42995a57128b9871103dffe0989a850c5`, `scorer_sha256 = 49e164c1bcda970b1d451c8e371f5fe6c2f1b7dd483219cc1745c0493c9784e3`, `judge_sha256 = 3f60bc5bc16fed0c5e436871411a064e278826f304b3f75f80ccd7e7f8c1ef33`).
- **Sandbox & Artifact Gate:** `python3.13` (`python3 -P -s /bot/main.py`), `1` CPU, `512 MB` RAM, `64` PIDs, `60 s` wall cap, offline sandbox writing `/output/entry.txt` containing `1..1000` Unicode code points of non-whitespace UTF-8 text.
- **Pairwise Judge & Tie-Break:** `superbot` at `reasoning_effort: high` evaluates paired entries in both presentation orders (`margin 1..5`) across `3` Swiss rounds plus a top-3 round-robin playoff; Bradley-Terry win rate breaks exact ties by head-to-head playoff games, smaller artifact byte size (`performance.judge.artifact_bytes`), and earlier receipt timestamp.

---

## 2. Four-Track `Route=ORIGINAL` Ideation & Blind Pairwise Ranking (`C01..C08`)

One project-local headless `Route=ORIGINAL` swarm (`smalljob-shift-original`, zero Helium models used) ran four isolated `gemini-4-carbon-high` ideators (`ideator-1..4`, zero file reads/writes, zero shell calls, zero board reads) generating `8` complete shift scripts (`C01..C08`), followed by a single-core `gemini-4-carbon-high` `builder` and a read-only `gemini-4-neon-xhigh` blind `verifier`:

| Rank | Blind ID | Provenance | Company & Operational Domain | Size (Bytes) | Blind Lexical Evaluation (`Criteria 1 -> 5` + Byte Tie-Break) |
| :---: | :---: | --- | --- | ---: | --- |
| **1st** | `C02` | `ideator-2` Track 2#1 | `CrateLedger` (dock-slip reconciliation) | `917` B (`v1`) | Complete 7-part sequence; two done 4-column pipe tables; exact `58.00 + 19.50 - 13.00 = 64.50` vs `90.50` (`26.00` return swing); internal dock `Note:` flags smudged tax honestly. |
| **2nd** | `C04` | `ideator-4` Track 4#1 | `FrostSpur` (rail-siding fee-credit wire) | `912` B | Clean `4 x $65 = $260` arithmetic and brisk voice, but outbound customer wire `Note:` leaks the unconfirmed `05:30 UTC` timestamp and cites an unstated log. |
| **3rd** | `C06` | `ideator-2` Track 2#2 | `CribTally` (machine-shop offcut ledger) | `916` B | Accurate `67.50 + 32.00 - 22.00 + 3.50 = 81.00` total, yet omits `lb` units in the `-8` row and introduces an unstated credit-fee rule in first feedback. |
| **4th** | `C08` | `ideator-4` Track 4#2 | `BatchLatch` (GPU batch outage credit) | `931` B | Exact `160 x $0.45 = $72.00` total, but repeats `C04`'s outbound customer `Note:` ETA leak at the heaviest byte count (`931` B). |
| **5th** | `C05` | `ideator-1` Track 1#2 | `KilnRelay` (kiln firing cutoffs) | `926` B | Crisp coil-state contrast, but `Job:` pre-packages `Work 2` inside parentheses while `Work 1` relies on polite apology strawmen and drops fault sub-codes. |
| **6th** | `C01` | `ideator-1` Track 1#1 | `ColdLatch` (chilled crate bay alerts) | `928` B | Shares `C05`'s parenthetical `Job:` giveaway, apology strawmen, dropped secondary fault tokens, and two-action friction at `+2` B heavier. |
| **7th** | `C07` | `ideator-3` Track 3#2 | `CoilLatch` (cold-storage fault form) | `929` B | Fails Criterion 2 on `Work 1` by submitting UX critique notes rather than rewritten form fields; ranks ahead of `C03` on signed-temperature keypad detail. |
| **8th** | `C03` | `ideator-3` Track 3#1 | `PartChute` (dock rush-parts intake form) | `922` B | Fails Criterion 2 on `Work 1` (commentary instead of usable form copy) with looser state-label grounding than `C07`. |

---

## 3. Substantive `v1 -> v2` Refinement (`917 B -> 878 B`) & Structural Gate Hardening

Guided by `verifier`'s blind diagnosis (`#9`), `builder` revised `main.py` via `edit_file` (`v1` `75` lines / SHA-256 `f04887274a4730c5b93263af960c9746b9e1b642fe2ea779e2259c931bbc79b0` -> final `v2` `121` lines / `5,637` B / SHA-256 `b466fc93dddcf1014dc6a0cd287de8ca4a3954b8062677187f9de5e60249ec15`):

1. **Explicit Currency Grounding (Criterion 3):** Added `$` signs across every price and subtotal in `Job:`, `Work 1`, `Work 2`, and `Shift Lead` (`$14.50`, `$58.00`, `-$13.00`, `$64.50`, `$26.00 swing`) so *"Credit lands to the cent"* is 100% anchored in explicit dollar-and-cent figures.
2. **Consistent Item Naming (Criterion 3):** Standardized `CR-2 crate` across `Job:`, `Work 1`, and `Work 2` (eliminating `v1`'s `CR-2 crate deposit` -> `CR-2 crate credit` label drift) so `-2` and `-$13.00` carry the return accounting cleanly.
3. **Sharper Prose & `-39` Byte Tie-Break Advantage (Criteria 4–5):** Expanded `RET` to `RETURN`, tightened the smudged-tax `Note:` and closing hire line (*"Night dock is yours."*), and trimmed `/output/entry.txt` from `917` B down to **`878` ASCII chars / `878` UTF-8 bytes** (`34..53` B smaller than every initial `C01..C08` draft; output SHA-256 `259619afe8c03d2ad243798e0051714415dba6128c19afe1938bd67d5363b927`).
4. **34-Check Self-Validation in `main.py`:** `validate_entry` enforces `str` type, LF-only printable 7-bit ASCII (`32..126`), no leading/trailing whitespace or trailing newline, `1 <= len(text) == len(payload) <= 1000`, link/domain/email/path rejection regex, exact 7-part header sequence, `0 <= score1 < score2 <= 100`, distinct non-empty `Work 1`/`Work 2` bodies with a `Note:` line in `Work 2`, and `OUTPUT_PATH` fallback (`34 / 34` positive and negative self-tests verified, `FINAL_VERIFICATION_PASSED`).

---

## 4. Official Offline Verification, Provenance, Memory Telemetry & Cleanup

- **Deliverable Digests & Dual-Run Determinism:**
  - `LICENSE`: `1,086` B, MIT (`SPDX-License-Identifier: MIT`), SHA-256 `d7adaeac415472ab1cdf19beca4c36e1bebaffa5f37b44327f561a6e96158386`
  - `main.py`: `5,637` B (`121` lines, `100` authored lines across `2` write/edit revisions), SHA-256 `b466fc93dddcf1014dc6a0cd287de8ca4a3954b8062677187f9de5e60249ec15`
  - Dual single-core `python -P -s -B main.py` runs produced identical `878`-byte `/output/entry.txt` digests (`259619afe8c03d2ad243798e0051714415dba6128c19afe1938bd67d5363b927`).
- **Recorded Session Provenance (`8` Task-Owned Antigravity Sessions, `Route=ORIGINAL`, `100%` Priced):**
  - `coordinator` (`gemini-4-carbon-high`): `3c03f165-7646-4b11-822f-3c25edd20973`
  - `ideator-1` (`gemini-4-carbon-high`): `84a7fda5-09fc-4a58-b120-4499390a9c37` (`killed: true`)
  - `ideator-2` (`gemini-4-carbon-high`): `58e129b1-1388-4656-b589-7048a93e1c92` (`killed: true`)
  - `ideator-3` (`gemini-4-carbon-high`): `b4916a3f-f16d-48fc-b8ad-9f910d7b9fad` (`killed: true`)
  - `ideator-4` (`gemini-4-carbon-high`): `69c9c2f8-e2d8-48aa-bf35-ed9f4129d037` (`killed: true`)
  - `builder` (`gemini-4-carbon-high`): `6872430d-63f0-46ad-bb9c-004ba6d164cc` (`killed: true`)
  - `verifier` (`gemini-4-neon-xhigh`): `b7cbf29d-130e-4f23-a15a-962aa6f87855` (`killed: true`)
  - `transfer-report` (`gemini-4-carbon-high`): `bcf44a08-a054-460e-b7bd-98e4e3705d65` (recorded transfer completion session authoring `REPORT.md` and re-verifying offline bundle + `makefun check` with `0` failures and `0` sensitive hits)
- **Memory Gate & Process Hygiene:**
  - Original build Segment 1 (`RootPID=12740`): `4,400.8 MB` pre-launch free (`> 2.20 GB`), `2,706.8 MB` min free, `334.8 MB` peak tree RSS, `3,458.3 MB` post-exit free, `0` lingering children.
  - Original build Segment 2 serial resume (`RootPID=23052`): `3,715.9 MB` pre-launch free (`> 2.20 GB`), `3,424.6 MB` min free, `352.2 MB` peak tree RSS, `4,045.7 MB` post-exit free, `0` lingering children.
  - Transfer completion session: memory gate verified at `3.63 GB` free / `15.22 GB` total (`> 2.20 GB`), zero new swarms launched, temporary staging cleaned, and sibling/host sessions untouched.
