# Wordless Standoff: Robot Vacuum vs. One Stubborn Sock — Engineering & Visual Report

> [!IMPORTANT]
> **Packaging & Repository Hygiene:** This public entry repository commits **only** the three text deliverables (`LICENSE`, `main.ts`, `REPORT.md`), staying well below `1 MiB`. Rendered images (`/output/entry.png` or `entry.png`) and archive bundles are never committed inside the repository. `transcripts.tar.gz` remains strictly outside the repository for external `--bundle` / `--transcripts` submission flags.

---

## (a) Official Kit & Gate Contract

- **Bounty ID:** `u-luna-dev-wordless-standoff-robot-vacuum-vs-one-3859e46a` (`program/v1`)
- **Kit Bundle SHA-256:** `caa9f167b7dad75cccffccc0bc336f4bb7a7365eb731eba7aa46f9fad0341834`
- **Runtime Contract:** Node 22 native type-stripping (`node main.ts`), erasable TypeScript syntax only (no `enum`, `namespace`, or parameter properties), built-in modules only (`node:fs`, `node:path`, `node:zlib`), zero external dependencies, zero network access, zero dynamic code execution, and zero stdout/stderr output on a normal exit (`exit_code = 0`).
- **Output Path & Determinism:** Writes to `process.env.OUTPUT_PATH || "/output/entry.png"` (parent directory created automatically). 100% deterministic via fixed-seed Mulberry32 (`makeRng`) and integer spatial hashing (`hash2`); zero `Math.random()`.
- **Rendering Engine & Tie-Break:** `2x2` supersampled (`2048 x 2048 -> 1024 x 1024` box-filtered) procedural editorial gouache & warm dark-umber (`#1F1510`) ink rasterizer on a flat `Uint8Array` framebuffer, paired with a deterministic lossless smallest-of-4 RGB24 PNG encoder (`adaptive 5-filter` vs. `all-Paeth` × `Z_DEFAULT_STRATEGY` vs. `Z_FILTERED`, `level: 9`) targeting crisp visual fidelity with compact byte size for the `Size` tie-break (`<= 1,048,576` bytes).
- **Content Rule:** **100% wordless** — zero letters, numerals, logos, punctuation, speech bubbles, or signatures anywhere in the rendered image.

---

## (b) 4-Track `Route=HELIUM` Ideation & Blind Ranking (`Gemini Neon (XHigh)`)

Eight visual-comedy staging concepts (`C01..C08`, two schemes across four ideation tracks) were produced and evaluated blind by `verifier` (`Gemini Neon (XHigh)`) strictly against Official Judge Criteria `1 -> 5`:

| Candidate | Author / Track | Title | Blind Rank | Picture-Editor Rationale |
| --- | --- | --- | :---: | --- |
| `C02` | `ideator-2` (`Scheme A`, Track 2: Halted Clean-Swath Borderline & Bristle Showdown) | *Dead-Stop Runway & The Cocked Bristle* *(Selected for `v1` prior to `verifier` spawn)* | **1st** | Best instant sight-gag geometry (Criteria 2 & 4): ruler-straight clean swath halting at a plowed "line-in-the-sand" ridge explains the conflict without words; nose-up braking vacuum + cocked 3-spoke bristle fan + snagged sock read vividly at thumbnail scale. |
| `C01` | `ideator-1` (`Scheme A`, Track 1: Low Rug-Level Sergio Leone Sunbeam & Tumbleweed) | *High-Noon Diamond-Lane Quick-Draw* | **2nd** | Strong classic quick-draw elegance and upright L-shaped sock anatomy on converging diamond tracks; loses narrowly to `C02` on physical braking slapstick. |
| `C08` | `ideator-4` (`Scheme B`, Track 4: Venetian-Blind Shadow Bars & Sock-Outlaw Staredown) | *Slatted Alley Quick-Draw* | **3rd** | Strong Spaghetti Western tension with dual tremor brushes, skid scuffs, S-curve sock, and slatted beam; dead-level angle foreshortens the clean swath vs. `C02`/`C01`. |
| `C05` | `ideator-1` (`Scheme B`, Track 1) | *Cinemascope Fringe Showdown* | **4th** | Clear graphic symmetry, iconic upright sock silhouette, and hair-tie tumbleweed gag; ultra-low horizon compresses rug-lane storytelling slightly. |
| `C04` | `ideator-4` (`Scheme A`, Track 4) | *Main Street Blind-Bar Crossfire* | **5th** | Great ankle-height blind-bar mood and skid/swath comedy, but cuff-down sock pose weakens instant sock-silhouette recognition. |
| `C06` | `ideator-2` (`Scheme B`, Track 2) | *Zig-Zag Mow-Lane & The Knotted Trench* | **6th** | Clever alternating mow-stripes gag, but higher camera weakens Western duel monumentality and knotted sock muddies thumbnail clarity. |
| `C07` | `ideator-3` (`Scheme B`, Track 3: Over-the-Shoulder Gunslinger Framing) | *Over the Sock's Frayed Cuff* | **7th** | Looming vacuum glare past 3/4 foreground sock works better than reverse OTS, yet sacrifices nose-to-nose negative-space balance. |
| `C03` | `ideator-3` (`Scheme A`, Track 3) | *Over the Vacuum's Bumper* | **8th** | Shooting over the vacuum's bumper conflicts geometrically with showing its front squint-visor and shrinks the sock in frame. |

---

## (c) Substantive `v1 -> v2` Multimodal Visual Refinement & Metrics

Following `verifier`'s blind multimodal critique of the `v1` render and code audit, `main.ts` was upgraded across all six prescribed craft, staging, and compression areas:

| Build | PNG Size | Size Delta | Render Time (1 CPU) | SHA-256 |
| --- | ---: | ---: | ---: | --- |
| `v1` | `626,891 B` (`612.2 KiB`) | Baseline | `2497.2 ms` | `927D1043CB37B1B2964B6E088987E23036B10268643B4C83BD7BF6F3B4418F81` |
| `v2` | **`296,202 B` (`289.3 KiB`)** | **`-52.8%`** | **`2350.8 ms`** | **`BAC7AC55D6B3DCE19919136AA0D206BF7643020783E247F2179FAECA94ECE991`** |

1. **Lower 3/4 Camera & Open Duel Gap:** Widened foreground rug perspective (`RUG_TL/TR y=340..326`, `RUG_BL/BR x=-164..1188`) and separated three clear focal beats: nose-up vacuum + cocked 3-spoke bristles stopping cleanly left of the ridge with visible tremor arcs and static ticks -> tapered crescent plowed ridge -> open sunlit duel lane with bouncing dust-bunny tumbleweed at `(548, 678)` -> defiant forward-leaning sock.
2. **Vacuum Acting & Masked Stetson Shadow:** Mapped both amber Eastwood squint slits directly in curved cylinder visor coordinates (`wallPt(nx, hT)`) with unified angled brow hoods. Built a swept Stetson-inspired LiDAR brim with pinched crown; masked the cast brim shadow strictly inside `deckMask` and the visor band (removing `v1`'s floating dark rectangle strip).
3. **Stubborn Sock Overhaul:** Painted the dark hollow ribbed cuff opening **on top** of the upper shaft lip (replacing `v1`'s occluded opening); added a folded bandito cuff brow with one crisp scowling V-fold (removing the sleeping-eyelid curves); pitched the upper shaft ~9° forward-left; sculpted anatomical curved stitched terracotta heel and toe gores; replaced `v1`'s 7 uniform staple loops with asymmetric snagged rug-pile tufts plus two taut pulled wool threads.
4. **Unified Clean Swath & Tapered Plowed Ridge:** Deleted the two stray misaligned border lines and unified swath edges in `swathBounds(lx)`. Switched the clean lane to brightened combed nap (preserving brightened Southwestern border diamonds underneath) halting cleanly at a bumper-height tapered crescent mound of bunched rug pile and grit.
5. **Unified Lighting & Soft Background:** Replaced the hard-edged beam boundary with a smooth diagonal upper-right sunbeam fading to `0` strictly inside its polygon, trimmed dust motes to ~20 delicate specks kept clear of the sock cuff, unified upper-right cast shadows converging across the duel gap, smoothed the windowsill saguaro cactus arms, and redrew the upper-left sofa as soft rounded un-outlined cushions with a throw pillow (fixing a single-point path-join polygon cut spotted during visual inspection).
6. **Lossless PNG Compression (`-52.8%`):** Removed high-frequency per-pixel weave, wood grain, heather noise, and full-canvas vignette residuals in favor of clean editorial gouache gradients and deliberate vector details, plus deterministic smallest-of-4 lossless filter/deflate selection (`296,202 B`, squarely inside the `140–360 KB` target).

---

## (d) Dual-Run Single-Core Determinism & IEEE CRC32 Gate Verification

Verified offline (`UV_THREADPOOL_SIZE=1`, `MAKEFUN_OFFLINE=1`) across two independent runs of `node main.ts` against `v2`:

| Check | Result |
| --- | --- |
| Run 1 (`_verify1.png`) | `exit=0`, `2415.5 ms`, `296,202 B`, `stdout=0 B`, `stderr=0 B`, SHA-256 `BAC7AC55D6B3DCE19919136AA0D206BF7643020783E247F2179FAECA94ECE991` |
| Run 2 (`_verify2.png`) | `exit=0`, `2379.8 ms`, `296,202 B`, `stdout=0 B`, `stderr=0 B`, SHA-256 `BAC7AC55D6B3DCE19919136AA0D206BF7643020783E247F2179FAECA94ECE991` |
| Determinism | **PASS** — Byte-for-byte identical SHA-256 across Run 1, Run 2, and `_v2_entry.png` |
| PNG Signature & `IHDR` | **PASS** — `89504E470D0A1A0A`, `1024 x 1024`, `bitDepth=8`, `colorType=2` (RGB), `size <= 1,048,576 B` |
| Chunk CRC32 Integrity | **PASS** — `IHDR` (`0xf07fbcd4`), `IDAT` (`0xf9567bcd`), `IEND` (`0xae426082`), exact EOF |
| `IDAT` Inflation | **PASS** — Inflates cleanly to exact `3,146,752 B` = `(1024 * 3 + 1) * 1024` |
| Code & Hygiene Audit | **PASS** — Built-ins only (`node:fs`, `node:path`, `node:zlib`), erasable TS, zero `Math.random()`, default `/output/entry.png` fallback, repo contains `LICENSE`, `main.ts`, `REPORT.md` only |
| Wordlessness | **PASS** — Verified visually at full and thumbnail scale; zero text, digits, logos, or glyphs |
