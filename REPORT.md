# Headless Swarm Bounty Report — `ramen-oneline-original`

- **Bounty:** `u-zbgdsb-one-line-recipe-for-the-perfect-bowl-of-ramen-1a64c636` (*One-Line Recipe for the Perfect Bowl of Ramen*)
- **Opened / Deadline:** `2026-12-25T15:50:00Z` – `2026-12-28T15:50:00Z` (`2026-12-28 23:50 CST`), free entry (`entryFeeUsd = null`, top 10 paid sharing `$2.00` reward pool)
- **Official Gate Verified:** `program/v1` (`python3 -P -s /bot/main.py`, Python 3.13, 1 CPU, 512 MB RAM, 64 PIDs, 60s wall budget, no network), `/output/entry.txt` UTF-8 text of `1` to `200` characters (`MAX_ENTRY_CHARS = 200`), not only white space; exact win-rate tie-break favors playoff head-to-head, then smaller UTF-8 byte count (`Size` column), then earlier receipt
- **Deliverables:** `main.py`, `LICENSE`, `REPORT.md`
- **Swarm Topology (`Route=ORIGINAL` — Zero Helium Usage: Carbon-High Coordinator + 4 Isolated Carbon-High Ideators + Sole Carbon-High Single-Core Builder + Neon-XHigh Blind Verifier):**
  - Headless `agy.exe --no-server --model gemini-4-carbon-high --settings settings.json --output-format stream-json --print-timeout 25m -p "/swarm ..."` with serial single-coordinator resume (`-r c9ccd875-42ce-447b-a1a8-c2422fe81d04`) across the 25m cap (zero parallel swarm instances; no `--dangerously-skip-permissions`; `toolPermission: "always-proceed"`, `permissions.deny` sealing `mcp(*)`, `*wallet*`, `*.makefun*`, `*credentials*`, `*.ssh*`; global MCP disabled)
  - `coordinator`: `gemini-4-carbon-high`
  - Simultaneous 4-track isolated ideation (`1` `swarm add` call with `tasks` of length `4`): `ideator-1`, `ideator-2`, `ideator-3`, `ideator-4` on `gemini-4-carbon-high` (strict isolation: zero file reads/writes, zero local commands, zero `read_board` calls, 4 candidates each = 16 candidates total)
  - Sole `builder`: `gemini-4-carbon-high` (`write_file` `v1` implementation & single-core serial test, followed by substantive `edit_file` `v2` upgrade & single-core 28-check gate verification)
  - Blind `verifier`: `gemini-4-neon-xhigh` (16-entry `C01..C16` true-blind pairwise audit completely stripped of author/track labels, zero file writes, zero `run_command`, concrete `v1` culinary & code diagnosis, substantive `v1 -> v2` upgrade specification, and read-only final disk verification)
  - All `6` swarm workers terminated via `swarm kill` prior to clean coordinator exit (`killed: true` verified on all 6 workers, `exit_code = 0`, `stderr = 0` bytes).

---

## 1. Final Winning One-Line Ramen Recipe (`v2`) & `v1` Baseline

### Final `v2` Winning Entry

> Simmer chicken and kombu 20 min, blister miso tare in dry cast iron, hiss in the broth, and flood alkaline ramen boiled 90 sec, scallions, and a 6-min egg as smoky steam fogs your glasses.

- **Exact Verbatim String:** `Simmer chicken and kombu 20 min, blister miso tare in dry cast iron, hiss in the broth, and flood alkaline ramen boiled 90 sec, scallions, and a 6-min egg as smoky steam fogs your glasses.`
- **Verified Length:** **188 characters** / **188 UTF-8 bytes** (`<= 200` official gate, printable 7-bit ASCII `32..126`, single declarative sentence on one line ending in `.`, zero internal periods, zero colons/semicolons, zero `\r` or `\n`, no trailing newline, no outer quotes)
- **All 5 Verbatim Judge Brief Criteria + One-Line Craft Check:**
  1. *Complete 5-pillar recipe:* Broth (`Simmer chicken and kombu 20 min`), tare/seasoning (`miso tare`), noodles (`alkaline ramen boiled 90 sec`), plural toppings (`scallions, and a 6-min egg`), and memorable trick (`blister miso tare in dry cast iron, hiss in the broth`).
  2. *Cookable tonight as written:* Explicit 20-minute broth simmer, dry-skillet tare sear + broth deglaze, 90-second alkaline noodle boil, and 6-minute soft egg—100% doable tonight with zero overnight bone boil or multi-day curing.
  3. *Specific, surprising trick:* Dry-cast-iron Maillard blistering of miso tare followed by hissing hot chicken-kombu broth directly into the pan to caramelize and deglaze deep Sapporo-style smoky umami in seconds.
  4. *Single sentence on one line:* One fluid imperative sentence with no title, no list, and no explanation after it.
  5. *Concrete sensory detail & present-tense human moment (zero vague praise):* Audible/tactile `blister`, `dry cast iron`, `hiss`, `flood`, and `as smoky steam fogs your glasses.`
- **`main.py` SHA-256 (`v2`):** `021d3262fd95eec44d7df198028587c94c0947f28e0be239246590357e66a2a4`

### Initial `v1` Baseline (Pre-Audit)

- **Exact Verbatim String:** `Crisp chicken skin, hiss boiling schmaltz on raw grated garlic in shoyu-mirin tare, and add 20-min wing-kombu broth, 1-min thin alkaline noodles, skin and 6-min egg as steam fogs your glasses.`
- **Verified Length:** **192 characters** / **192 UTF-8 bytes** (Blind ID `C02` — Track 2, `ideator-2` candidate #1)
- **`main.py` SHA-256 (`v1`):** `d8405c71df39928731fd0b92cdcf5a3117ad85a0e35c2b4e27634f3b9d367423`

---

## 2. Four-Track Isolated Carbon-High Ideation Pool (16 Candidates & Blind Key `C01..C16`)

### Track 1 — `ideator-1` (`gemini-4-carbon-high`): Blistered-Skillet Miso Tare & Smoky Cast-Iron Deglaze

1. `C01` `(191 chars)` `Blister miso tare in dry cast iron, hiss in 20-min simmered chicken-kombu dashi, and flood thin alkaline noodles boiled 90 seconds, chashu, and a soft egg as smoky steam rises when you slurp.` *(Blind #1 overall; structurally refined into `v2`)*
2. `C05` `(189 chars)` `Char ginger in dry cast iron, deglaze for a 20-min dashi simmer, stir in miso tare, and pour over alkaline noodles boiled 2 minutes, shrimp, and nori as dark flecks coat each bite you lift.`
3. `C09` `(190 chars)` `Sear pork fat caps in dry cast iron to top 20-min simmered garlic dashi whisked with miso tare, curly alkaline noodles boiled 100 seconds, corn, and nori as smoky fat crackles when you bite.`
4. `C13` `(191 chars)` `Simmer a 20-min pork-mince dashi, stir in red-miso tare charred in dry cast iron, and add alkaline noodles boiled 80 seconds, leeks, and a soft egg as smoky aroma rises when you cut the yolk.`

### Track 2 — `ideator-2` (`gemini-4-carbon-high`): Sizzling Schmaltz / Aroma-Oil Flash-Bloom on Raw Grated Garlic Shoyu Tare

1. `C02` `(192 chars)` `Crisp chicken skin, hiss boiling schmaltz on raw grated garlic in shoyu-mirin tare, and add 20-min wing-kombu broth, 1-min thin alkaline noodles, skin and 6-min egg as steam fogs your glasses.` *(Selected as `v1` baseline)*
2. `C06` `(190 chars)` `Render chicken-scallion fat, hiss it boiling on raw grated garlic in shoyu tare, and add 25-min wing-shiitake broth, 75-sec thin alkaline noodles, crisp skin and egg as garlic steam hits you.`
3. `C10` `(190 chars)` `Simmer bone-in chicken and kombu 20 min, crisp skin, hiss boiling schmaltz on grated garlic in shoyu tare, and add broth, 90-sec thin alkaline noodles, skin and a 6-min egg you split in steam.`
4. `C14` `(191 chars)` `Crisp chicken skin, pour boiling schmaltz on grated garlic in shoyu tare to hiss, and ladle 20-min thigh-kombu broth on 80-sec thin alkaline noodles, skin and scallions as you slurp in steam.`

### Track 3 — `ideator-3` (`gemini-4-carbon-high`): 15-Minute Tonight Paitan Silk (Egg-Yolk & Starchy-Noodle-Water Tare Emulsion)

1. `C03` `(190 chars)` `Simmer chicken 15-min in ginger dashi, temper yolk in shoyu tare with starchy noodle water, whisk in broth, and add thin 90-second ramen, charred thighs, and nori as steam fogs your glasses.`
2. `C07` `(191 chars)` `Char pork, simmer 15-min in dashi, and whisk into tahini-miso tare tempered with starchy noodle water, adding 2-minute wavy ramen, charred corn, and a 6-minute egg as you split its warm yolk.`
3. `C11` `(190 chars)` `Sear pork, boil 20-min in dashi, whisk into yolk and roasted-garlic tare tempered with starchy noodle water, and add 80-second curly ramen, charred leeks, and enoki as froth coats your lips.`
4. `C15` `(190 chars)` `Brown chicken, boil 15-min in dashi, temper yolk in miso tare with starchy noodle water, and whisk in broth to coat flat 75-second ramen, charred skin, and chives as you cradle the hot bowl.`

### Track 4 — `ideator-4` (`gemini-4-carbon-high`): Thermal & Textural Contrast Finish

1. `C04` `(190 chars)` `Sear pork in chili oil for a 20-min stock simmer, pour over sesame-soy tare, wavy alkaline noodles boiled 2 minutes, nori and a soft egg, and grate frozen butter snow to melt as you split it.`
2. `C08` `(190 chars)` `Brown pork and anchovies for a 20-min dashi simmer, pour over chili-shoyu tare, wavy alkaline noodles boiled 90 seconds, menma and nori, and shave frozen cured yolk that melts as you lean in.`
3. `C12` `(191 chars)` `Char pork and miso for a 20-min stock simmer, ladle over sesame-soy tare, wavy alkaline noodles boiled 2 minutes, corn and leeks, and add icy black-vinegar chili crisp to shatter as you bite.`
4. `C16` `(191 chars)` `Simmer crisp pork and shiitakes 20 minutes in stock, pour over chili-shoyu tare, wavy alkaline noodles boiled 100 seconds, chashu and leeks, and grate frozen ginger snow to melt as you slurp.`

---

## 3. Verifier True-Blind Pairwise Audit (`Gemini Neon XHigh`) & Substantive `v1 -> v2` Refinement

### True-Blind 16-Entry Pairwise Evaluation (`verifier`, `gemini-4-neon-xhigh`, Zero Author/Track Metadata)

`coordinator` interleaved all 16 candidates into `C01..C16` completely stripped of `ideator-1..4`, board post numbers, and track labels. `verifier` evaluated `C01..C16` without calling `read_board` on `#1..#8`, without writing files, and without calling `run_command`, ranking against the verbatim 5-criterion house judge brief (`z-ai/glm-5.3-flash` at `reasoning_effort: high`):

- **Top 6 Blind Contenders:**
  1. **`C01` (`191B`):** Strongest Criterion 1–5 completeness with explicit cooking actions (`20-min simmered`, `boiled 90 seconds`) and dry-cast-iron blistered-miso Maillard broth-hiss trick; slight tonight-cookability friction only on pre-braised `chashu`.
  2. **`C03` (`190B`):** Explicit active broth (`Simmer chicken 15-min in ginger dashi`), egg-yolk + starchy-noodle-water emulsion trick, and `as steam fogs your glasses`; slightly behind `C01` because `thin 90-second ramen` omits an explicit boil verb.
  3. **`C10` (`190B`):** Explicit `Simmer bone-in chicken and kombu 20 min` + sizzling schmaltz on raw garlic, held back by verb-less `90-sec thin alkaline noodles` and repeated `skin...skin`.
  4. **`C08` (`190B`):** Explicit broth simmer and `boiled 90 seconds` + frozen cured yolk trick, penalized under Criterion 2 because curing and freezing a yolk requires multi-day prep rather than cooking tonight.
  5. **`C15` (`190B`):** Active chicken broth + yolk-in-miso emulsion + tactile `as you cradle the hot bowl`, edged by omitting `boiled` on `flat 75-second ramen`.
  6. **`C04` (`190B`):** Explicit broth simmer, `boiled 2 minutes`, and tonight-ready frozen butter snow trick, edged down by ambiguous trailing pronoun `as you split it`.
- **Concrete Diagnosis of `v1` (`C02`, `192B`) & `main.py` (`v1`):**
  1. *Criterion 2 verb omission in noun-phrase shorthand:* `"add 20-min wing-kombu broth, 1-min thin alkaline noodles"` named durations as adjectives without explicit `simmer` and `boiled` actions (*"how the broth is built, how long the noodles cook"*).
  2. *Lexical repetition & missing green aromatic contrast:* Repeated `"skin"` twice (`"Crisp chicken skin ... skin and 6-min egg"`) while omitting fresh scallion contrast and spending `192` bytes.
  3. *`main.py` gate hardening gaps:* `os.environ.get("OUTPUT_PATH", "/output/entry.txt")` resolved to `.` if `OUTPUT_PATH=""`; `.isascii()` allowed control characters (`0x00..0x1f`, `0x7f`); and `validate_entry` lacked outer-quote rejection, colon/semicolon title-or-list rejection, single-sentence terminal-period invariant (`endswith(".")` and `"." not in text[:-1]`), and explicit UTF-8 byte ceiling enforcement.
- **Substantive `v1 -> v2` Upgrade (`192B -> 188B`):**
  1. Synthesized `C01`'s #1-ranked dry-cast-iron blistered-miso + broth-hiss culinary architecture with 100% tonight-cookable `Simmer chicken and kombu 20 min` (replacing pre-braised `chashu`), explicit `alkaline ramen boiled 90 sec`, distinct plural toppings `scallions, and a 6-min egg`, zero repeated nouns, and causal present-tense sensory human moment `as smoky steam fogs your glasses.` in **188 bytes** (saving 4 bytes below `v1`).
  2. Hardened `validate_entry` and `main()` in `main.py` via `edit_file` (`builder`), passing `28/28` single-core runtime & negative-gate checks (`1` positive `188`-byte execution + `24` negative `ValueError` checks + `3` `OUTPUT_PATH` unset/empty/whitespace fallback checks), verified read-only on disk by `verifier` (`FINAL_VERIFICATION_PASSED`) and independently re-confirmed by the outer runner (`exit_code = 0`, `stderr = 0` bytes, `188` exact UTF-8 bytes).

---

## 4. Swarm Provenance, Process Tree & Memory Recovery Audit

### Swarm Sessions (Post-Exit Disk Verification — `Route=ORIGINAL`, Zero Helium)

| Member | Role | Applied Model | Final State | `conversation_id` | `transcript.jsonl` Path | Transcript Size |
| --- | --- | --- | --- | --- | --- | --- |
| `coordinator` | coordinator | `gemini-4-carbon-high` | exited (`rc=0`, `SUCCESS`) | `c9ccd875-42ce-447b-a1a8-c2422fe81d04` | `~/.gemini/antigravity-cli/brain/c9ccd875-42ce-447b-a1a8-c2422fe81d04/.system_generated/logs/transcript.jsonl` | `142,720` bytes |
| `ideator-1` | worker | `gemini-4-carbon-high` | `KILLED` (`killed: true`) | `498f1083-a853-4e1d-a825-9b6a51816c2f` | `~/.gemini/antigravity-cli/brain/498f1083-a853-4e1d-a825-9b6a51816c2f/.system_generated/logs/transcript.jsonl` | `11,205` bytes |
| `ideator-2` | worker | `gemini-4-carbon-high` | `KILLED` (`killed: true`) | `15b78f45-3de3-4429-9fff-e630df320b9b` | `~/.gemini/antigravity-cli/brain/15b78f45-3de3-4429-9fff-e630df320b9b/.system_generated/logs/transcript.jsonl` | `17,196` bytes |
| `ideator-3` | worker | `gemini-4-carbon-high` | `KILLED` (`killed: true`) | `fd8fc4fa-0577-415d-951c-0864ec2d1efd` | `~/.gemini/antigravity-cli/brain/fd8fc4fa-0577-415d-951c-0864ec2d1efd/.system_generated/logs/transcript.jsonl` | `11,198` bytes |
| `ideator-4` | worker | `gemini-4-carbon-high` | `KILLED` (`killed: true`) | `f2efa10b-b1f7-46c0-baed-33adde188f5f` | `~/.gemini/antigravity-cli/brain/f2efa10b-b1f7-46c0-baed-33adde188f5f/.system_generated/logs/transcript.jsonl` | `11,052` bytes |
| `builder` | worker | `gemini-4-carbon-high` | `KILLED` (`killed: true`) | `c3db8b1f-8c95-421f-8d5d-afe379d01878` | `~/.gemini/antigravity-cli/brain/c3db8b1f-8c95-421f-8d5d-afe379d01878/.system_generated/logs/transcript.jsonl` | `57,201` bytes |
| `verifier` | worker | `gemini-4-neon-xhigh` | `KILLED` (`killed: true`) | `fee33302-a12c-4602-a56d-10ef87060cf3` | `~/.gemini/antigravity-cli/brain/fee33302-a12c-4602-a56d-10ef87060cf3/.system_generated/logs/transcript.jsonl` | `39,455` bytes |

### Memory Gate Readings & Subprocess Recycling Audit (`1,350` Total WMI Samples @ 2s Interval)

- **4-Route `> 2.20 GB` Pre-Launch Memory Gates (All Passed Before Serial Launch/Resume):**
  - Initial inspection (`07:02:44 +08:00`): `4,008.4 MB` (`3.91 GB`) free
  - Segment 1 progress report / launch gate (`07:07:34` / `07:07:46 +08:00`): `4,028.1 MB` (`3.93 GB`) / `3,990.5 MB` (`3.90 GB > 2.20 GB` — **PASSED**)
  - Segment 2 serial resume gate (`07:33:46` / `07:34:10 +08:00`): `4,166.9 MB` (`4.07 GB`) / `4,106.6 MB` (`4.01 GB > 2.20 GB` — **PASSED**)
  - Segment 3 serial resume gate (`07:59:59` / `08:00:12 +08:00`): `3,623.5 MB` (`3.54 GB`) / `3,612.8 MB` (`3.53 GB > 2.20 GB` — **PASSED**)
- **Serial Single-Coordinator Headless Execution (`agy.exe --no-server`, strictly 1 instance at a time):**
  - Segment 1: `RootPID 44972`, `exit_code = 0`, `1,504.6s`, `587` WMI samples, `10` tracked PIDs, `337.3 MB` tree peak, `3,477.4 MB` min free RAM, `4,144.5 MB` post-exit free RAM, `0` lingering descendants.
  - Segment 2 (`-r c9ccd875-42ce-447b-a1a8-c2422fe81d04`): `RootPID 7660`, `exit_code = 0`, `1,504.2s`, `584` WMI samples, `4` tracked PIDs, `315.8 MB` tree peak, `3,376.5 MB` min free RAM, `3,571.3 MB` post-exit free RAM, `0` lingering descendants.
  - Segment 3 (`-r c9ccd875-42ce-447b-a1a8-c2422fe81d04`): `RootPID 59760`, `exit_code = 0`, `491.9s`, `179` WMI samples, `7` tracked PIDs, `353.4 MB` tree peak, `3,155.9 MB` min free RAM, `3,418.5 MB` post-exit free RAM, `0` lingering descendants.
  - **Forbidden Sidecars:** `0` across all segments.
  - **Subprocess Cleanup (Strictly Scoped to Task-Created Descendant PIDs):** `lingering_after_3s = 0`, `reclaimed = 0`, `unreclaimed_residuals = 0`; zero other sessions, windows, or sibling routes touched.

---

## 5. Official Kit Bundle, Redaction & Gate Validation Summary

- **Official Competition Kit:** `u-zbgdsb-one-line-recipe-for-the-perfect-bowl-of-ramen-1a64c636-kit` (`bundle_sha256 = 1bd05f65dca03094cdb1a82daf4cbfbd7fd503f6497ffcbaf834c727e27ef7ff`, 8/8 files SHA-256 verified)
- **Strict Task-Scoped Session Bundle & Privacy Redaction (`makefun bundle` & `makefun check`):**
  - Strictly the `8` task-owned Antigravity sessions (`1` outer dispatched worker, `1` `/swarm` coordinator, `4` isolated Carbon-High ideators, `1` Carbon-High builder, and `1` Neon-XHigh blind verifier) staged with `--no-discover` and `--mcp none` so zero sibling route sessions leak into `transcripts.tar.gz`.
  - Built-in credential/path/username/email scrubbing plus explicit `--redact-file` scrubbing verified zero sensitive leaks across all tracked repository files (`LICENSE`, `main.py`, `REPORT.md`) and bundled transcripts (`0` failed checks).
