# Kitchen Perfumery: Black Opium-Inspired EdP (`v2`) — Engineering & Bench-Chemistry Report

> [!IMPORTANT]
> Packaging hygiene: the entry repository commits strictly the three text deliverables `LICENSE`, `main.py`, and `REPORT.md` (`<< 1 MiB` total). Verification transcript bundles (`transcripts.tar.gz`) remain strictly outside the entry repository.

## (a) Official Kit & Gate Contract

| Field | Value |
|---|---|
| Competition ID | `u-goldbars-kitchen-perfumery-an-inspired-by-black-b10415b4` |
| Title | Kitchen Perfumery: An Inspired-by Black Opium Recipe |
| Bundle SHA-256 | `ac20e57df549c6ddea2b8792cfad0a327e35047d61dd046d000f1c7e2f72891f` |
| Fee / Access | Free open entry (`entryFeeUsd = null`) |
| Runtime | `program/v1`, Python 3.13 (`python3 -P -s /bot/main.py`) |
| Sandbox Limits | 1 CPU, 512 MB RAM, 64 PIDs, 60 s wall budget, offline |
| Output Contract | `/output/entry.txt`, UTF-8 plain text, `1..1000` characters |
| Judging | `z-ai/glm-5.3-flash` / `superbot` (`high`) pairwise bench-chemist review |
| Tournament | 3 Swiss rounds + top-5 playoff |
| Exact-Tie Break | Smaller UTF-8 byte length (`Size`) |

Every entry must present an original small-batch DIY perfume inspired by Black Opium across the eight canonical notes (`black coffee`, `vanilla`, `jasmine`, `orange blossom`, `pear`, `pink pepper`, `patchouli`, `cedar`) with gram weights, beginner-safe mixing steps, distinct maceration and curing durations, and patch-test safety notes, keeping bitter dark coffee clearly ahead of sweet vanilla.

## (b) Final `v2` Formula vs. `v1` Baseline & Bench-Chemist Olfactive Architecture

### Version Summary & Hashes

| Metric | `v1` Baseline (`C02`) | Final `v2` Entry | Delta |
|---|---|---|---|
| LF Bytes / Chars | `905` | `884` | `-21` bytes |
| CRLF-Simulated Chars | `921` (`17` lines) | `900` (`17` lines) | `-21` chars (`<= 950` cap) |
| Active Dissolved Solids | `5.145 g` (`17.15%` EdP) | `5.190 g` (`17.30%` EdP) | `+0.045 g` (`+0.15 pp`) |
| Coffee : Vanilla (active) | `2.00 : 1.35` (`1.4815:1`) | `2.15 : 1.30` (`1.6538:1`) | `+0.1723` bitter lead |
| Bottle Headspace | `~35 mL` (overflow risk) | `50 mL` (`~14 mL` swirl) | Physical defect fixed |
| SHA-256 (UTF-8, LF, no trailing NL) | `1aff01479942d19980b275f0a9c504712c81fde4f51876477c9f03aff58d2240` | `be6712040ad89dad1b07d45934301c42c46c990815ed3180e5a1e2adbb743a58` | Dual-run deterministic |

### Verbatim Final `v2` Output (`884` bytes, pure 7-bit printable ASCII, LF)

```text
Black Opium-Inspired EdP 30.00g (20% w/w)
Top 0.50g:
Pink pepper CO2 0.30g
Pear accord 10% EtOH 0.20g
Heart 0.70g:
Jasmine sambac abs 10% EtOH 0.40g
Orange blossom abs 10% EtOH 0.30g
Base 4.80g:
Dark-roast black coffee CO2 2.15g
Vanilla planifolia abs 1.30g
Dark patchouli oil 0.70g
Virginia cedar oil 0.65g
95% perfumer's ethanol (SDA 40B, no rubbing/water) 24.00g
1. Tare dry 50mL amber bottle (0.01g/200g+ scale); weigh Base->Heart->Top, new pipettes, tare 0.00g; cap, swirl 60s, no heat.
2. Seal 6.00g conc.; macerate dark 15-20C 72h.
3. Tare, add 24.00g ethanol, swirl. Cure dark 4wk/28d, swirl weekly; chill 24h, paper-filter wax haze; fill atomizer.
4. No neat use; check supplier IFRA Cat. 4 (jasmine/orange blossom/pink pepper/naturals; patch test won't replace). Test 1 drop cured EdP inner forearm 24-48h delayed; wash/stop if irritated. Flammable: no heat/flame/eyes/kids.
```

### Exact `Decimal` Stoichiometric Table (`v2`)

| Tier | Ingredient | Poured (`g`) | Dilution | Active (`g`) | `%` of `5.190 g` Actives | `% w/w` of `30.00 g` EdP (poured / active) |
|---|---|---:|---|---:|---:|---:|
| Top | Pink pepper CO2 | `0.30` | neat (`100%`) | `0.300` | `5.78%` | `1.00%` / `1.00%` |
| Top | Pear accord 10% EtOH | `0.20` | `10% EtOH` | `0.020` | `0.39%` | `0.67%` / `0.07%` |
| Heart | Jasmine sambac abs 10% EtOH | `0.40` | `10% EtOH` | `0.040` | `0.77%` | `1.33%` / `0.13%` |
| Heart | Orange blossom abs 10% EtOH | `0.30` | `10% EtOH` | `0.030` | `0.58%` | `1.00%` / `0.10%` |
| Base | Dark-roast black coffee CO2 | `2.15` | neat (`100%`) | `2.150` | `41.43%` | `7.17%` / `7.17%` |
| Base | Vanilla planifolia abs | `1.30` | neat (`100%`) | `1.300` | `25.05%` | `4.33%` / `4.33%` |
| Base | Dark patchouli oil | `0.70` | neat (`100%`) | `0.700` | `13.49%` | `2.33%` / `2.33%` |
| Base | Virginia cedar oil | `0.65` | neat (`100%`) | `0.650` | `12.52%` | `2.17%` / `2.17%` |
| Subtotal | Fragrance concentrate (`Top+Heart+Base`) | `6.00` | mixed | `5.190` | `100.00%` | `20.00%` / `17.30%` |
| Carrier | `95%` perfumer's ethanol (`SDA 40B`) | `24.00` | carrier | — | — | `80.00%` / — |
| Total | Finished EdP batch | `30.00` | — | `5.190` | — | `100.00%` / `17.30%` |

*(Row `%` of actives sums to `100.01%` due to two-decimal rounding; exact `Decimal` fractions sum to `100.0000%`.)*

Olfactive balance: `coffee + vanilla` drives `3.450 g` (`66.47%` of actives) with a `1.6538:1` bitter coffee lead; `jasmine + orange blossom + pear` stays restrained at `0.090 g` (`1.73%` of actives, `0.30%` active EdP); `dark patchouli + Virginia cedar` grounds the accord at `1.350 g` (`26.01%` of actives, `2.33%` / `2.17%` EdP) without turning earthy-heavy.

### Bench Procedure & IFRA Safety Discipline

- **Headspace & weighing**: `30.00 g` of `80% w/w` ethanol EdP occupies `~36.0 mL` at `20 C` (`24.00/0.808 + 6.00/0.95 = 29.7 + 6.3 mL`). Upgrading from `v1`'s `~35 mL` bottle to a `50 mL` dry amber bottle supplies `~14 mL` (`~28%`) swirling headspace on a `0.01 g / 200 g+` scale using fresh pipettes per material and pourable extracts (no solid waxy vanilla CO2 butter).
- **Distinct two-stage aging**: `72 h` neat concentrate maceration in cool/dark `15-20 C` precedes dilution with `24.00 g` ethanol, followed by a `4 wk / 28 d` ethanol cure with weekly swirls and a `24 h` cold chill + paper filtration specifically to clear natural coffee/vanilla wax haze before filling the atomizer.
- **IFRA & patch-test safety**: prohibits neat skin application, names supplier IFRA Category 4 check materials (`jasmine`, `orange blossom`, `pink pepper`, `naturals`), clarifies that patch tests never replace IFRA compliance, and requires a `24-48 h` delayed inner-forearm test of 1 drop cured EdP plus flammability warnings.

## (c) 4-Track Isolated `HELIUM` Ideation Pool (`C01..C08`) & Double-Blind Judgment

Four isolated `gemini-helium-high` ideators (`post_message` only, zero file/shell/`read_board` access) generated eight anonymized candidates. **`v1` (`C02`) was locked by `coordinator` prior to spawning `verifier`;** the `gemini-4-neon-xhigh` double-blind ranking was recorded strictly for judgment/experiment pairing prior to any file read, not as a basis for swapping `v1`.

| ID | Source | Track / Profile | LF Bytes | C:V Ratio | Neon Blind Rank | Key Strength / Trade-off |
|---|---|---|---:|---:|---:|---|
| `C01` | `ideator-1` (A) | Track 1, `50.00 g` `20%` Classic (Jasmine-led) | `898` | `1.42:1` | `8th` | Softest C:V ratio; `2.90%` patchouli; omits item `g` |
| `C02` | `ideator-2` (A) | Track 2, `30.00 g` `20%` Vertical Low-Waste (**locked `v1`**) | `905` | `1.48:1` | `2nd` | Cleanest beginner vertical format & `sambac`/Virginia cedar |
| `C03` | `ideator-3` (A) | Track 3, `50.00 g` `18%` Dry-Roast (Heart coffee) | `907` | `1.50:1` | `5th` | Dry base; solid vanilla CO2 butter friction & dense inline text |
| `C04` | `ideator-4` (A) | Track 4, `40.00 g` `20%` Dual-Coffee (CO2 + bean abs.) | `896` | `1.45:1` | `6th` | High C+V share; requires buying two coffee extracts |
| `C05` | `ideator-1` (B) | Track 1, `50.00 g` `20%` Classic (Orange-blossom-led) | `896` | `1.50:1` | `7th` | Strong C:V; `3.00%` patchouli heavy; omits item `g` |
| `C06` | `ideator-2` (B) | Track 2, `30.00 g` `20%` Vertical (bean abs. + Vanilla CO2) | `895` | `1.58:1` | `4th` | Crisp `30 g` layout; neat Madagascar Vanilla CO2 butter risk |
| `C07` | `ideator-3` (B) | Track 3, `50.00 g` `18%` Dry-Roast (Espresso CO2) | `905` | `1.59:1` | `1st` | Top blind score; dense inline layout & fruitier `grandiflorum` |
| `C08` | `ideator-4` (B) | Track 4, `40.00 g` `20%` Single-Extract (High-roast abs.) | `897` | `1.52:1` | `3rd` | Good bottle/EtOH detail; `!=` syntax & vague vanilla species |

## (d) Substantive `v1 -> v2` Refinement & Verification

Retaining `v1`'s `30.00 g` (`20% w/w`) vertical bench-note architecture, `v2` improved both chemistry and validation without swapping candidates:

1. **Formula & Bench Upgrades**: shifted Base to `4.80 g` (`2.15 g` coffee / `1.30 g` vanilla / `0.70 g` patchouli / `0.65 g` Virginia cedar) and Heart to `0.70 g` (`0.40 g` jasmine / `0.30 g` orange blossom), fixed bottle volume `~35 mL -> 50 mL`, added `scale`, `new pipettes`, explicit `24.00 g ethanol`, `wax haze`, `fill atomizer`, supplier IFRA Cat. 4 materials list, and `24-48 h delayed` inner-forearm patch test while cutting `21` bytes (`905 -> 884` LF bytes; `921 -> 900` CRLF-simulated chars).
2. **`validate_entry()` Hardening (5 Blocks, stdlib-only `Decimal`)**:
   - Length & encoding: `MAX_ENTRY_CHARS = 1000`, `MAX_CRLF_CHARS = 950`, pure 7-bit printable ASCII + LF, no `\r`/`\t`/blank lines/leading or trailing spaces.
   - Zero Markdown/code syntax: rejects `**`, `__`, `` ` ``, `!=`, `|`, headings, bullets, and links.
   - Strict structure & tier placement: header regex, `Top -> Heart -> Base` order, all 8 notes placed inside their expected tiers, descending `>= 0.15 g` weights, exact `Decimal` tier/concentrate/ethanol/batch sums, strict `[1, 2, 3, 4]` steps.
   - Active dissolved aromatic solids: parses `(\d+)% EtOH` dilutions and enforces `15%–20%` active EdP, `coffee:vanilla >= 1.50`, `C+V >= 60%` actives, `florals+pear <= 5%` actives, `20%–30%` woods actives, and `patchouli <= 2.5%` EdP via exact cross-multiplication.
   - Cross-step bench & IFRA safety: bottle `>= 45 mL` + scale + `no heat` (Step 1), exact concentrate mass + `72 h` maceration (Step 2), exact ethanol mass + `4wk/28d` cure + `chill 24h` + `paper-filter` + `atomizer` (Step 3), and supplier IFRA Cat. 4 allergen list + `24-48h delayed` `inner forearm` patch test + `flammable` (Step 4).
3. **Determinism & Gate Verification (single-core offline `python -P -s -B`)**:
   - Dual independent runs produced byte-for-byte identical output (`EXIT=0`, zero stdout/stderr, `884` bytes, SHA-256 `be6712040ad89dad1b07d45934301c42c46c990815ed3180e5a1e2adbb743a58`).
   - `resolve_output_path("   ")`, `resolve_output_path("")`, and `resolve_output_path(None)` (with `OUTPUT_PATH` unset) all resolve to `/output/entry.txt`.
   - Negative gate suite: **`38/38` rejected as expected** (`None`, `123`, and all 16 mutation groups `g1..g16`, verifying the exact expected `TypeError`/`ValueError` diagnostic on every case, including `g3` CRLF `> 950` with LF `<= 950`).

## (e) Swarm Session Provenance

| Member | Role | Applied Model | `conversation_id` | Isolation / Tool Scope | Teardown |
|---|---|---|---|---|---|
| `coordinator` | Coordinator & `v1` Baseline Selector | `gemini-4-carbon-high` | `fb17de22-d00f-48c0-be72-05abe922e7bb` | Kit audit (`competition.yaml`), locked `v1` (`C02`) pre-verifier, anonymized `C01..C08` orchestration & teardown | `coordinator (active until exit)` |
| `ideator-1` | Track 1 Isolated Formulator (`50.00 g` `20%` EdP) | `gemini-helium-high` | `966e2e5c-5401-41a7-a2d7-d9c71fc7fb3a` | Isolated `post_message` only (zero file/shell/`read_board`; authored `C01`, `C05`) | `killed: true` |
| `ideator-2` | Track 2 Isolated Formulator (`30.00 g` `20%` EdP) | `gemini-helium-high` | `843f6e0d-7072-4625-9166-f907128315fd` | Isolated `post_message` only (zero file/shell/`read_board`; authored `C02` [`v1`], `C06`) | `killed: true` |
| `ideator-3` | Track 3 Isolated Formulator (`50.00 g` `18%` EdP) | `gemini-helium-high` | `1da6203b-eb54-43aa-850f-1605821c37ca` | Isolated `post_message` only (zero file/shell/`read_board`; authored `C03`, `C07`) | `killed: true` |
| `ideator-4` | Track 4 Isolated Formulator (`40.00 g` `20%` EdP) | `gemini-helium-high` | `4a857a91-42ba-4044-b7ac-b13714df0ab5` | Isolated `post_message` only (zero file/shell/`read_board`; authored `C04`, `C08`) | `killed: true` |
| `builder` | Sole File Author & Single-Core Gate Engineer | `gemini-helium-high` | `234e9984-89cc-4c8c-801d-104e81228062` | Sole `write_file` (`LICENSE`, `main.py` `v1`, `REPORT.md`), `edit_file` (`main.py` `v2`), single-core `python -P -s -B`; no `#1..#7` | `killed: true` |
| `verifier` | Double-Blind Bench-Chemist Auditor & Verifier | `gemini-4-neon-xhigh` | `f7a77b63-5f4f-4cb1-9106-6c490487f948` | Blind `1st..8th` ranking (`#9`) prior to `read_file`; read-only `read_file` audit (`#10`, `#13`); zero write/edit/shell; no `#1..#7` | `killed: true` |

Final read-only verifier verdict: **`FINAL_VERIFICATION_PASSED`**.
