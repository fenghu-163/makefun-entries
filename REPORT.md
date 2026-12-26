# Eight Arms, One Ramen Pot — Engineering & Visual Provenance Report

> [!IMPORTANT]
> **Packaging & Repository Hygiene**: The public entry repository commits **only** clean text deliverables (`LICENSE`, `main.ts`, `REPORT.md`) totaling well under `1 MiB` (no `.png` artifacts or `.tar.gz` archives committed in-repo). The multi-agent conversation archive (`transcripts.tar.gz`) remains strictly outside the entry repository for external `--bundle` / `--transcripts` upload during submission.

## 1. Official Competition Kit & Gate Contract

- **Competition**: **Eight Arms, One Ramen Pot** (`u-bryanphan-eight-arms-one-ramen-pot-918097a0`)
- **Official Kit Bundle SHA-256**: `b725936c440dd6cbad4396d034cfbc43cb5f9e563831163366829a19112d728c`
- **Container & Runtime Contract**:
  - Executed via `node /bot/main.ts` under `node:22-slim` native TypeScript type-stripping (`1` CPU core, `512 MB` RAM limit, `60s` wall-clock cap, `100%` offline, zero external packages).
  - Uses strictly Node built-in modules (`node:fs`, `node:path`, `node:zlib`) and erasable TypeScript syntax (`0` `Math.random()`, `0` stdout/stderr bytes on normal exit).
  - Writes `/output/entry.png` (or `process.env.OUTPUT_PATH`) as a deterministic `1024 x 1024` 8-bit RGB24 lossless PNG (`colorType = 2`, `<= 1,048,576` bytes hard gate; playoff head-to-head tie-break favors smaller byte size; `thinking_revised >= 2` substantive tool writes/edits).

## 2. Interleaved Candidate Sheet (`C01..C08`) & Ideation Provenance (`Route=ORIGINAL`)

Four isolated parallel ideation tracks (`ideator-1..4`, two candidates each) produced an anonymized 8-candidate sheet (`C01..C08`), all designed for `2048 x 2048 -> 1024 x 1024` (`2x2` box-filter) supersampled gouache & warm dark-umber (`#1E110D`) ink rendering with `100%` wordless visual storytelling:

| ID | Provenance | Title & 8-Arm Choreography Summary |
| :--- | :--- | :--- |
| `C01` | `ideator-1` (Track 1A) | **"One Gleaming Bead"** — Symmetrical cross-counter hammered-copper cauldron; 7 arms run rush-hour ramen service while Arm 8 daintily dabs one brow sweat bead with a folded white handkerchief. |
| `C02` | `ideator-2` (Track 2A) | **"Diagonal Cascade & Hammered-Copper Hearth"** — Low 3/4 diagonal *hinoki* bar stepping 3 bowls toward late-night guests while Arm 8 holds a miniature ceramic tasting spoon (one glowing broth drop) to pursed mouth. |
| **`C03`** | **`ideator-3` (Track 3A)** | **"The Grand Hearth Fan" (Coordinator-Selected `v1`/`v2` Baseline)** — Symmetrical low-angle proscenium over one center hammered-copper cauldron; unobstructed *hachimaki* octopus master works 8 distinct clockwise lanes while Arm 8 calmly taps a front-center brass counter service bell (`"Ding!"` concentric golden chime arcs) as two foreground diners gasp and grin. |
| `C04` | `ideator-4` (Track 4A) | **"Bullseye Steam Tunnel"** — Frontal dark-iron cauldron with a towering center steam column where Arm 8 fans a round viewing window via bamboo *uchiwa*. |
| `C05` | `ideator-1` (Track 1B) | **"The Hachimaki Cinch"** — Diagonal service rush where Arm 8 hooks up to the chef's temple to cinch his white *hachimaki* knot taut. |
| `C06` | `ideator-2` (Track 2B) | **"Centered Cast-Iron Proscenium & Dual-Wing Slide"** — Elevated 3/4 cast-iron cauldron fanning 3 bowls across the counter while Arm 8 curls upward with a miniature tasting spoon. |
| `C07` | `ideator-3` (Track 3B) | **"The Diagonal Express Line"** — Receding diagonal *hinoki* bar from upper-left dark-iron cauldron to lower-right diners with Arm 8 tapping a miniature brass service bell. |
| `C08` | `ideator-4` (Track 4B) | **"Diagonal Copper-Glow Periscope"** — Diagonal golden steam billow from mid-left copper cauldron with Arm 8 fanning a circular porthole via bamboo *uchiwa*. |

## 3. Blind Verifier Ranking & `Route=ORIGINAL` Experimental Discipline

- **Blind Ranking Recorded by `verifier` (`Gemini Neon (XHigh)`) against Official Judge Criteria `1 -> 5`**:
  - `1st`: `C02` (*"Diagonal Cascade & Hammered-Copper Hearth"*)
  - `2nd`: `C03` (*"The Grand Hearth Fan"*)
  - `3rd`: `C07` (*"The Diagonal Express Line"*)
  - `4th`: `C01` (*"One Gleaming Bead"*)
  - `5th`: `C06` (*"Centered Cast-Iron Proscenium & Dual-Wing Slide"*)
  - `6th`: `C05` (*"The Hachimaki Cinch"*)
  - `7th`: `C08` (*"Diagonal Copper-Glow Periscope"*)
  - `8th`: `C04` (*"Bullseye Steam Tunnel"*)
- **Explicit `Route=ORIGINAL` Protocol Note**:
  - `C03` (*"The Grand Hearth Fan"*) was selected directly by `coordinator` (`Gemini Carbon (High)`) and implemented by `builder` (`Gemini Carbon (High)`) as `v1` **prior** to spawning `verifier`.
  - In strict accordance with `Route=ORIGINAL` experimental isolation, Neon's blind ranking was recorded strictly as independent benchmark judgement; the submission concept was **NOT** derived from or switched to Neon's `#1` pick (`C02`).
  - Instead, `verifier` audited `_v1_entry.png` multimodally and prescribed surgical visual and compression refinements directly on `C03` for `v2`.

## 4. Eight-Arm Clock-Sector Choreography & Gouache Rasterizer Architecture

The procedural renderer (`main.ts`) rasterizes an internal `2048 x 2048` canvas using tile-culled (`32 x 32` px) analytical distance fields, smooth-minimum (`smin`) SDF anatomy, `C^2` Gaussian-bell radial hearth lighting, and `2x2` box-filter downsampling to `1024 x 1024`:

- **Hero Subject & Hearth**: Unobstructed coral-vermilion *shokunin* octopus master wearing a twisted white *hachimaki* headband behind one centered riveted hammered-copper cauldron (`cx = 512`) roaring over flickering orange-gold hearth flames.
- **Arm 1 (`~8:00` Lower-Left Counter)**: Sweeps around the left flank with a foreground pushing curl sliding vermilion **Hero Bowl #1** leftward across bright glide streaks toward the gasping commuter diner.
- **Arm 2 (`~9:45` Upper-Left Cauldron)**: Hoists a tilted woven bamboo *tebo* strainer with shake-motion arcs, cascading unbroken golden wavy alkaline noodles and backlit droplets into the simmering cauldron broth.
- **Arm 3 (`~11:15`) & Arm 4 (`~1:00` Mid-Air Pour)**: Arm 3 tilts a long wooden *hishaku* ladle pouring a glowing parabolic golden-amber broth arc with splash crown into unobstructed indigo wave-emblem **Bowl #2**, cradled aloft by Arm 4.
- **Arm 5 (`~2:15`) & Arm 6 (`~3:30` Right Plating Pass)**: Arm 5 wields *saibashi* chopsticks lowering a molten-yolk *ajitama* egg alongside *narutomaki* and emerald scallions while Arm 6 fans seared spiral *chashu* and crisp *nori* into cream **Staged Bowl #3**.
- **Arm 7 (`~4:45` Lower-Right Counter)**: Presses a soft multi-Bezier folded white linen bar cloth onto the polished honey-cedar *hinoki* counter beside steaming indigo **Served Bowl #4** and the beaming young diner.
- **Arm 8 (`~6:00` Front-Center Comedy Payoff)**: Rises into a poised butler overhead arch, curling one tip onto the gleaming **Brass Counter Service Bell** plunger (`"Ding!"` rendered `100%` wordlessly via dark-umber-haloed golden chime arcs and 4-point sparkles).

## 5. Substantive `v1 -> v2` Multimodal Refinement & Gate Verification Metrics

| Version | PNG Size (Bytes) | Single-Core Render Time | Deterministic Output SHA-256 | Gate Status |
| :--- | :---: | :---: | :--- | :---: |
| `v1` Baseline | `558,555` B (`545.5 KiB`) | `3476 ms` | `6edd1d751dec004d95e3dc67fd672ef9a8a824a6a7b1c9770c0c70cf372ab722` | Baseline |
| **`v2` Final** | **`348,050` B (`339.9 KiB`, `-37.7%`)** | **`2496 ms`** (`2514` / `2466 ms` audit) | **`a3f3b193785b8251b80af55539b3989a67e3bafc54eff6e0328f6aa91d1dd841`** | **`FINAL_VERIFICATION_PASSED`** |

### Summary of All 8 Surgical `v1 -> v2` Upgrades (`#10 -> #12 -> #14`)
1. **Z-Order & Seamless Tentacle Roots**: Rendered `drawHinokiCounter` and lower arm bodies (`Arms 1, 7, 8`) before `drawHeroCopperCauldron` so the copper rim overlaps lower roots naturally with zero bolted-on ink caps and **both** forged brass cauldron side handles `100%` exposed; added `drawOctopusCollarSeamlessBlend` over `Arms 2..6` joints beneath unobstructed `drawOctopusChefDetails`.
2. **Un-Occluded Mid-Air Bowl #2, Arm 4 & Parabolic Broth Pour**: Repositioned indigo wave-emblem **Bowl #2** into clean negative space (`638, 376`) cradled underneath by **Arm 4**, placed **Arm 3**'s tilted wooden ladle cup below the chef's chin (`486, 365`) pouring an unbroken golden parabolic broth arc with splash crown, and re-routed **Arms 5 & 6** cleanly below `y = 444..498`.
3. **Unbroken *Tebo* Noodle Cascade**: Raised the woven bamboo *tebo* strainer (`304, 328`) with rim shake-arcs, drew **Arm 2** behind the basket/handle first, and rendered an unbroken golden wavy noodle cascade & backlit droplets splashing directly into the cauldron broth (`434, 499`).
4. **Counter Storytelling & Thumbnail-Crisp Brass Bell `"Ding!"`**: Added a foreground pushing curl on **Arm 1** actively sliding vermilion **Hero Bowl #1** across bright glide streaks; rendered **Arm 7** and **Arm 8** as seamless single tentacles pressing a multi-Bezier folded white linen bar cloth (beside indigo **Served Bowl #4**) and arching overhead with butler poise onto the front-center **Brass Service Bell** plunger (`512, 724`), backing all 3 concentric golden chime arcs (`r = 36, 50, 64`), radial ticks, and 4-point sparkles with dark-umber contrast halos; enlarged bowl toppings `+12%`.
5. **Visible Hearth Burner Flames & Organic Broth Simmer**: Rendered the cast-iron burner grate and 11 multi-Bezier orange-gold-white flame tongues (`y = 628..658`) *after* the copper cauldron belly (with boosted lower-copper flame bounce) and replaced uniform broth bubbles with organic clustered simmer pearls and convection foam crescents.
6. **Velvety Feathered Backlit Steam (`drawSoftSteamPlume`)**: Replaced sharp-edged ribbon steam with continuous `C^2` radial- and longitudinal-feathered backlit vapor plumes across the background halo, cauldron, and all bowls.
7. **Smooth Ghibli Multi-Bezier Foreground Diners**: Rebuilt both 3/4-back-profile corner diners using densely sampled closed `sampleMultiCubic` Bezier silhouettes, curved necks, sculpted ears/hands, draped coat/scarf folds, and warm golden hearth rim-lighting.
8. **Lossless RGB24 PNG Optimization (`348,050` B)**: Fixed symmetric rounding in `glowPx`, switched `fillRadialGlow` to `C^2` bell falloff, narrowed corner vignette (`r2 > 0.84`), simplified dark background micro-lines, applied perceptually smooth gouache palette coherence stabilization, and benchmarked all 6 PNG filter modes (`0..4` + `Adaptive`) at `{ level: 9, memLevel: 9 }` (`Z_DEFAULT_STRATEGY` vs `Z_FILTERED`). Independent dual-run gate audit confirmed `exit_code = 0`, `0 B` stdout/stderr, bit-for-bit identical SHA-256 across 3 renders, valid IEEE CRC32s, `IHDR 1024x1024` 8-bit RGB24, exact `3,146,752` inflated scanline bytes, and `100%` wordless visual clarity.

## 6. Task-Owned Swarm Session Provenance

| Roster Role | Conversation / Session UUID | Model ID (`Display Name`) |
| :--- | :--- | :--- |
| `coordinator` | `94d943f6-4f50-4421-9e52-39c7e4b7c124` | `gemini-4-carbon-high` (`Gemini Carbon (High)`) |
| `ideator-1` | `0f253bec-703a-40df-8c83-1c723ec2e558` | `gemini-4-carbon-high` (`Gemini Carbon (High)`) |
| `ideator-2` | `eee74c51-1e41-4fdc-b2da-2967cd30e2b4` | `gemini-4-carbon-high` (`Gemini Carbon (High)`) |
| `ideator-3` | `2545f54f-4a2a-4389-a603-af53acb96080` | `gemini-4-carbon-high` (`Gemini Carbon (High)`) |
| `ideator-4` | `73276928-9a56-4c95-bee7-17e07e96dc0f` | `gemini-4-carbon-high` (`Gemini Carbon (High)`) |
| `builder` | `31f16c14-2175-437b-9aa8-8f5c61b4f9ae` | `gemini-4-carbon-high` (`Gemini Carbon (High)`) |
| `verifier` | `ffd4d032-cef9-4c5d-97e7-f1918c3e2c3b` | `gemini-4-neon-xhigh` (`Gemini Neon (XHigh)`) |
