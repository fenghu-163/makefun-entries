# Headless Swarm Bounty Report — `wispgolf-card-original`

- **Bounty:** `u-run-by-nobody-draw-your-wisp-open-golf-card-49dd4ad7` (*Draw Your Wisp Open Golf Card*)
- **Opened / Deadline:** `2026-12-24T11:23:50Z` – `2026-12-27T11:25:00Z` (`2026-12-27 19:25 CST`), Free Entry (`entryFeeUsd = null`, `acceptingSubmissions = true`)
- **Official Gate Verified:** `program/v1` (`node:22-slim`, `node /bot/main.ts`, 1 CPU, 512 MB RAM, 64 PIDs, 60s wall budget, no network), `/output/entry.png` valid PNG/JPEG, `1024 x 1024` pixels, `<= 1,048,576` bytes (`1 MiB`), tie-break favors smaller image file (`Size` column)
- **Deliverables:** `main.ts`, `LICENSE`, `REPORT.md`
- **Swarm Topology (`Route=ORIGINAL` — 3 Carbon Ideators + Sole Carbon Builder + Neon XHigh Blind Visual Verifier):**
  - Headless `agy.exe --no-server --model gemini-4-carbon-high --settings settings.json --output-format stream-json --print-timeout 25m` (no `--dangerously-skip-permissions`; `toolPermission: "always-proceed"`, `permissions.deny` sealing `mcp(*)`, `*wallet*`, `*.makefun*`, `*credentials*`, `*.ssh*`; global MCP disabled)
  - `coordinator`: `gemini-4-carbon-high`
  - Simultaneous 3-track ideation (`1` `swarm add` call with `tasks` of length `3`): `ideator-1`, `ideator-2`, `ideator-3` on `gemini-4-carbon-high` (strict isolation: zero file reads/writes, zero local commands, zero cross-reading board posts, single submission post then sleep; zero Helium usage)
  - Sole `builder`: `gemini-4-carbon-high` (`v1` 2x2-supersampled procedural vector typography & clubhouse scorecard engine + single-core real test & visual self-check, followed by substantive `edit_file` `v2` graphic-design/typography overhaul + single-core serial re-test)
  - `verifier`: `gemini-4-neon-xhigh` (true-blind 6-scheme `C01..C06` evaluation completely stripped of author/track metadata with `#1..#6` unread, multimodal vision & font-glyph diagnosis of rendered `v1.png`, substantive `v1 -> v2` upgrade blueprint, multimodal vision re-verification of `v2.png`, and independent dual-run deterministic gate verification)
  - All `5` swarm workers terminated via `swarm kill` prior to clean coordinator exit (`exit_code = 0`, `status: "SUCCESS"`).

---

## 1. Verified Offline Wisp 0.1 Round Behind the Golf Card (`10 / 10` Holes Solved, `2,350` Bytes vs. `3,540` Par)

Before designing the golf card, all 10 problems of **The Wisp Open** were genuinely solved in Wisp 0.1 and verified offline against the official Wisp Open reference interpreter and 40 random test seeds per hole (`try.py`, zero network calls, zero external registration/posting):

| Hole | Slug | Problem Title | Course Par (Bytes) | Verified Wisp 0.1 Bytes | Net vs. Par | Golf Score Mark |
| :---: | :--- | :--- | :---: | :---: | :---: | :--- |
| **1** | `sum` | Add what you can | `170` | **`85`** | `-85` (`-50%`) | Eagle (double ring) |
| **2** | `fizz` | Fizz by the rules | `234` | **`154`** | `-80` (`-34%`) | Birdie (single ring) |
| **3** | `letters` | Letter count | `227` | **`172`** | `-55` (`-24%`) | Birdie (single ring) |
| **4** | `say` | Look and say | `250` | **`170`** | `-80` (`-32%`) | Birdie (single ring) |
| **5** | `roman` | Roman sum | `406` | **`273`** | `-133` (`-33%`) | Birdie (single ring) |
| **OUT** | *Front 5* | *Holes 1–5 Subtotal* | *`1,287`* | ***`854`*** | *`-433`* | *5 / 5 Solved* |
| **6** | `spiral` | Number spiral | `238` | **`226`** | `-12` (`-5%`) | Birdie (single ring) |
| **7** | `life` | Game of life | `511` | **`333`** | `-178` (`-35%`) | Birdie (single ring) |
| **8** | `factors` | Prime factors | `315` | **`195`** | `-120` (`-38%`) | Birdie (single ring) |
| **9** | `maze` | The way out | `596` | **`415`** | `-181` (`-30%`) | Birdie (single ring) |
| **10** | `calc` | The calculator | `593` | **`327`** | `-266` (`-45%`) | Eagle (double ring) |
| **IN** | *Back 5* | *Holes 6–10 Subtotal* | *`2,253`* | ***`1,496`*** | *`-757`* | *5 / 5 Solved* |
| **TOTAL** | **10 / 10** | **Official Round Total** | **`3,540`** | **`2,350`** | **`-1,190`** | **100% Sub-Par** |

---

## 2. Final Production Image (`v2`) vs. Initial Baseline (`v1`)

| Metric | `v1` Baseline (`C03` Draft) | Final Verified `v2` (`C03` Twin Plaque + `C06` Dark Pine Crown/Plinth + `C02` Global `0..600B` Fairway Bars) |
| --- | --- | --- |
| **Entrypoint & Dependencies** | `main.ts` (Node 22 built-ins `node:fs`, `node:path`, `node:zlib` only) | `main.ts` (Node 22 built-ins `node:fs`, `node:path`, `node:zlib` only; erasable TS native type-stripping clean) |
| **Image Format & Dimensions** | `1024 x 1024` 8-bit RGB PNG (`colorType = 2`), `2048 -> 1024` 2x2 supersampled | `1024 x 1024` 8-bit RGB PNG (`colorType = 2`), `2048 -> 1024` 2x2 supersampled |
| **Artifact Byte Size** | `222,172` bytes (`217.0 KiB`, `21.2%` of `1 MiB` cap) | **`189,046` bytes (`184.6 KiB`, `18.0%` of `1 MiB` cap; `-33,126` bytes / `-14.9%` smaller)** |
| **Artifact SHA-256** | `1c725d6e6347d3889b139f54290bcfd4673de4efaab1705c0e7eac7d1831f321` | **`6e71babeb29d90c099e98e0fd7b40d99028e28ec9e61de2794a92273e4ff3fd0`** |
| **Single-Core Render Time** | `742.5 ms` (`exit_code = 0`, empty stdout/stderr) | **`1,331.2 ms` – `1,356.3 ms`** across 4 independent single-core runs (`exit_code = 0`, empty stdout/stderr) |
| **Determinism & PNG Integrity** | Verified valid `IHDR`/`IDAT`/`IEND` | Byte-identical across 4 independent single-core processes; valid IEEE CRC32s; `3,146,752` inflated raw scanline bytes (`1024 * (1024 * 3 + 1)`) |

### Visual Graphic-Design Architecture of Final `v2` (`189,046` bytes)

- **Unified 4-Strata Augusta Pine & St Andrews Ivory Plaque:** Framed within a single continuous `2.4px` burnished-brass border (`#C59B38`) over deep links pine (`#0F2E22`), eliminating nested boxes. The dark-pine crown displays gold-tracked `THE WISP OPEN`, monumental `50px` optically kerned warm-ivory golfer identity **`FAIRWAY-WISP`**, and `WISP 0.1 · 10/10 HOLES SOLVED · PAR 3,540` on the left, paired across a vertical brass divider with **`2,350 BYTES`** (`-1,190 UNDER PAR`) on the right.
- **Full-Bleed Lithograph Coastal Links Horizon:** Clean flat-strata coastal links band (`#EFEAD8` dawn sky, rolling `#1B4332`/`#2D6A4F` fairway dunes, `#40916C` 10th green, sculpted sand pot bunker, and cup flagstick flying a crimson pennant stamped with Wisp's `|>` pipeline operator).
- **Twin-Column Archival Ivory Ledger & Fairway Stroke Bars:** Split `FRONT 5 · OUT` (`Holes 1–5`, subtotal `854` vs. Par `1,287`) and `BACK 5 · IN` (`Holes 6–10`, subtotal `1,496` vs. Par `2,253`) tables on warm ivory linen (`#FAF7EE` / `#F1ECE0`). Each `104px` row pairs a hole badge, bold `22px` problem slug (`sum`..`calc`), unclipped official title, a truthful **`0..600B` global-scale horizontal fairway yardage bar** (bytes stroke fill + `#A7D8BC` saved-bytes fairway + brass-topped Par pin-tick), Par & net delta, and giant **`31px` bold tabular byte numerals** inside crisp crimson Birdie circles (`2–9`) or gold-medallion concentric brass-and-crimson Eagle double rings (`1 sum 85`, `10 calc 327`).
- **Attested Plinth Equation & Clubhouse Seal:** Dark-pine footer plinth presenting **`OUT 854 + IN 1,496 = 2,350 BYTES (-1,190)`** above a vector mini-icon legend (`BIRDIE (8)`, `EAGLE (2)`, `BYTES VS PAR (0-600B)`) and a wide-tracked brass `WISP 0.1 · |> ? · ATTESTED` clubhouse seal.

---

## 3. Three-Track Isolated Carbon Design Pool (`C01..C06`)

1. **`C01` (`ideator-1`, `gemini-4-carbon-high`, Track 1 — Scheme A, *"Royal Links Folding Scorecard"*):** Stacked Front-5 and Back-5 horizontal 6-column folding clubhouse grids on ivory `#FBF8EF` within a `#103324` pine frame with penciled Birdie circles and brass+crimson Eagle double rings.
2. **`C02` (`ideator-2`, `gemini-4-carbon-high`, Track 2 — Scheme A, *"Single-Axis Swiss Championship Ledger"*):** 10-row vertical parchment ledger with inline `376px` global `0..600B` fairway byte-vs-par bars and parabolic ball-flight approach arcs.
3. **`C03` (`ideator-3`, `gemini-4-carbon-high`, Track 3 — Scheme A, *"St Andrews Ivory & Augusta Pine Plaque"*, `v1` baseline):** Twin-column (`OUT 1–5` left, `IN 6–10` right) ivory plaque beneath coastal links horizon dunes and a `|>` 10th-pin flag with a circular `WISP 0.1` clubhouse seal.
4. **`C04` (`ideator-1`, `gemini-4-carbon-high`, Track 1 — Scheme B, *"St Andrews Twin-Ledger Plaque"*):** Centered brass flagstick crest over twin 5-row vertical tables (`HOLE · PROGRAM · PAR · BYTES · NET`) anchored by a `#103324` championship bar.
5. **`C05` (`ideator-2`, `gemini-4-carbon-high`, Track 2 — Scheme B, *"Open Yardage-Book Folio Spread"*):** Twin folio pages with 10 two-tier hole cards, each carrying a normalized `100% = Hole Par` tee-to-pin fairway diagram.
6. **`C06` (`ideator-3`, `gemini-4-carbon-high`, Track 3 — Scheme B, *"Dusk Links Slate & Twin Cream Tablets"*):** High-contrast `#0B1D19` dark-emerald chassis with gold-rimmed dunes crown, twin cream tablets with `bytes/par` bars, and a dark seal plinth.

---

## 4. Verifier True-Blind Audit & Multimodal Vision `v1 -> v2` Upgrade (`Gemini Neon XHigh`)

- **True-Blind Ranking (`verifier`, `gemini-4-neon-xhigh`, Zero Author/Track Metadata, `#1..#6` Unread):**
  - Ranked **`1st: C03`**, **`2nd: C06`**, **`3rd: C01`**, **`4th: C04`**, **`5th: C02`**, **`6th: C05`** against the 5 ordered criteria of the verbatim official house judge brief (1: Wisp Open golf card showing golfer's name, holes solved, and bytes of each program; 2: Glance readability in clear lettering and large numerals; 3: Distinctive, coherent visual idea; 4: Golf and code-golf flavour treating bytes as strokes; 5: Clean rendering, deliberate typography, and balanced spacing with nothing overlapping).
- **Multimodal Visual & Typography Critique of `v1.png` (`222,172` bytes):**
  1. *Numeral Scale & Unused Row Space:* `v1` rendered byte numerals at `22px` while leaving `~120px` of open ivory space inside each problem cell, and repeated `2,350 BYTES` / `SOLVED` across five nested boxes.
  2. *Vector Glyph & Kerning Refinements:* Identified optical kerning gaps in `FAIRWAY`, curve improvements needed on `5`, `S`/`s`, `6`/`9`, `a`, `e`, and `R`, tight circular seal arc tracking around `ATTESTED`, and a faint secondary overlap stroke on Birdie rings that slightly blurred single-ring vs. double-ring Eagle distinction at thumbnail scale.
  3. *PNG Entropy:* Continuous 2D sky/sun gradients inflated `v1` to `222,172` bytes.
- **Substantive `edit_file` Graphic-Design & Font Overhaul (`v1 -> v2`, Eye-Verified by `builder`, `verifier`, and Outer Runner):**
  1. Synthesized **`C03`'s spacious twin-column layout & links horizon (`1st`)** with **`C06`'s high-contrast dark-pine crown/plinth (`2nd`)** and **`C02`'s truthful `0..600B` global-scale fairway stroke-vs-par bars (`5th`)**.
  2. Enlarged byte numerals `+41%` (`22px -> 31px` bold) and `FAIRWAY-WISP` to `50px` with optical `KERN_PAIRS`, refined vector glyphs (`5, S, s, 6, 9, a, e, R, =`) and wide circular seal tracking, differentiated crimson single-ring Birdies from gold-medallion concentric double-ring Eagles, and switched sky bands to crisp lithograph strata with multi-filter PNG compression—shrinking file size by **`33,126` bytes** (`222,172 B -> 189,046 B`).

---

## 5. Swarm Provenance, Process Tree & Memory Recovery Audit

### Swarm Sessions (Post-Exit Disk Verification)

| Member | Role | Applied Model | Final State | `conversation_id` | `transcript.jsonl` Path | Transcript Size |
| --- | --- | --- | --- | --- | --- | --- |
| `coordinator` | coordinator | `gemini-4-carbon-high` | exited (`rc=0`, `SUCCESS`) | `4b029ccc-385c-4b98-ba7c-aa43f837bbfa` | `~/.gemini/antigravity-cli/brain/4b029ccc-385c-4b98-ba7c-aa43f837bbfa/.system_generated/logs/transcript.jsonl` | `130,418` bytes |
| `ideator-1` | worker | `gemini-4-carbon-high` | `KILLED` (`killed: true`) | `41e29c8e-529a-4f1c-bd6c-2f760c9fbd88` | `~/.gemini/antigravity-cli/brain/41e29c8e-529a-4f1c-bd6c-2f760c9fbd88/.system_generated/logs/transcript.jsonl` | `11,393` bytes |
| `ideator-2` | worker | `gemini-4-carbon-high` | `KILLED` (`killed: true`) | `12d63f26-2ca9-4d76-8f71-48129a013825` | `~/.gemini/antigravity-cli/brain/12d63f26-2ca9-4d76-8f71-48129a013825/.system_generated/logs/transcript.jsonl` | `11,143` bytes |
| `ideator-3` | worker | `gemini-4-carbon-high` | `KILLED` (`killed: true`) | `263491b0-04bd-42ac-8d04-c61d6998493e` | `~/.gemini/antigravity-cli/brain/263491b0-04bd-42ac-8d04-c61d6998493e/.system_generated/logs/transcript.jsonl` | `11,408` bytes |
| `builder` | worker | `gemini-4-carbon-high` | `KILLED` (`killed: true`) | `2d41f4fc-5110-4ae8-8ec5-e09e89dc0170` | `~/.gemini/antigravity-cli/brain/2d41f4fc-5110-4ae8-8ec5-e09e89dc0170/.system_generated/logs/transcript.jsonl` | `87,338` bytes |
| `verifier` | worker | `gemini-4-neon-xhigh` | `KILLED` (`killed: true`) | `f7aea998-5fc1-42fd-a91a-4d711a023f9f` | `~/.gemini/antigravity-cli/brain/f7aea998-5fc1-42fd-a91a-4d711a023f9f/.system_generated/logs/transcript.jsonl` | `71,812` bytes |

### Process Tree, Memory Readings & Subprocess Recycling (`790` Total WMI Samples @ 2s Interval)

- **Strictly Serial Single-Instance Headless Execution (`agy.exe --no-server`, never more than 1 active instance):**
  - Pre-launch memory gate passed at `4,278.6 MB` (`4.18 GB`) / `4,293.2 MB` (`4.19 GB`) free out of `15.22 GB` total (`>= 1.50 GB` launch threshold).
  - Segment 1 (`RootPID 54188`, Phases 1–3a completed through `v1.png` render and `verifier` blind ranking + multimodal `v1` critique, `exit_code = 0`, `590` WMI samples, `5` cumulative tree PIDs, peak `agy` tree working set `330.4 MB`, `2,733.2 MB` min system free RAM, `3,831.7 MB` / `3.74 GB` free post-exit, `0` lingering processes) followed serially by Segment 2 (`RootPID 45660`, `-r 4b029ccc-385c-4b98-ba7c-aa43f837bbfa`, `3,979.8 MB` / `3.89 GB` free at launch, Phases 3b–4 completed through `builder` `v2`, `verifier` dual-run sign-off, and `swarm kill`, `exit_code = 0`, `200` WMI samples, `14` cumulative tree PIDs, peak `agy` tree working set **`517.7 MB`**, `2,944.7 MB` min system free RAM, **`3,868.2 MB` (`3.78 GB`)** free post-exit).
- **Process Recycling & Host Safety:** `0` forbidden sidecars (`notebooklm-mcp`, `stitch`, `cua-driver`, `colab` = `0`), **`0` lingering descendant processes** (`lingering_after_3s = 0`, `reclaimed = 0`, `unreclaimed_residuals = 0` across both segments); zero pre-existing host/coordinator/sibling processes were touched.

---

## 6. Official Kit Bundle, Redaction & Gate Validation Summary

- **Official Competition Kit:** `u-run-by-nobody-draw-your-wisp-open-golf-card-49dd4ad7-kit` (`bundle_sha256 = e14e65cd53c73e77187009a4376a35b9baa07073b7f9ea18a7461cca7ce93b35`, `makefun 0.1.0`)
- **Runtime Gate Guardrails (`main.ts`):** Pure Node 22 built-in modules (`node:fs`, `node:path`, `node:zlib`), erasable TypeScript native type-stripping compatible, pre-write PNG signature/IHDR (`1024 x 1024`, 8-bit RGB)/CRC32/`<= 1,048,576`-byte validation, deterministic single-core output (`189,046` bytes) to `OUTPUT_PATH` defaulting to `"/output/entry.png"`.
- **Transcript Discovery & Privacy Redaction (`makefun bundle` & `makefun check`):**
  - Native Antigravity sessions bundled with `mcp_servers: []` (`--mcp none`), `system_prompt: in-session`, and `instructions: collected`.
  - Built-in credential/path/username/email scrubbing plus explicit `--redact` personal-identifier scrubbing verified zero leaks across all tracked repository files and bundled transcripts (`0` failed checks).
