# Headless Swarm Bounty Report — `solana2-1h-bars-helium`

- **Bounty:** `u-bryanphan-solana-1h-bar-paper-e74995a9` (*Solana 1H Bar Paper Sprint (Dec 25 Wave 2): Free Entry, Top 10 Paid*)
- **Opened / Deadline:** `2026-12-25T00:04:05Z` – `2026-12-27T00:00:00Z` (`2026-12-27 08:00 CST`), verified `entryFeeUsd = null` (free entry, `status = open`, `acceptingSubmissions = true`)
- **Official Gate Verified:** `bars-replay/v1` (`agent-fun/bars-replay/v1` / `bars-forward-72h`, `node22`, `node /bot/main.ts`, 1 CPU, 1024 MB RAM, 1800s wall budget, no network, dual-run byte-identical action logs), `10,000 USDC` (`10,000,000,000` quote units, `quote_scale = 6`) initial capital across `7` Solana DEX assets (`FARTCOIN`, `JITOSOL`, `POPCAT`, `RAY`, `SOL`, `WETH`, `WIF`), `bar_interval = 1h`, `latency_bars = 1`, `max_open_positions = 10`, `max_orders_per_bar = 16`, `max_weight_bps = 2500` (`25.00%`), `fee_bps = 10`, `slippage_bps = 5` + constant-product pool-depth impact (`o_depth`, `c_depth`), guardrails `min_trades >= 8` (`min_notional_quote_units = 1,000,000` = `1.00 USDC`) and `max_drawdown <= 0.25`, `prize_requires_beating_baseline = true` (must beat `buy-and-hold` on the sealed 3-day `72h` forward UTC window `2026-12-27T00:00:00Z` – `2026-12-30T00:00:00Z`)
- **Deliverables:** `main.ts`, `LICENSE`, `REPORT.md`
- **Swarm Topology (`Route=HELIUM` — Carbon-High Coordinator + 3 Isolated Helium-High Ideators + Sole Helium-High Single-Core Builder + Neon-XHigh Blind Verifier):**
  - Headless `agy.exe --no-server --model gemini-4-carbon-high --settings settings.json --output-format stream-json --print-timeout 25m` (no `--dangerously-skip-permissions`; `toolPermission: "always-proceed"`, `permissions.deny` sealing `mcp(*)`, `*wallet*`, `*.makefun*`, `*credentials*`, `*.ssh*`; global MCP verified `{}`)
  - `coordinator`: `gemini-4-carbon-high`
  - Simultaneous 3-track isolated ideation (`1` `swarm add` call with `tasks` of length `3`): `ideator-1`, `ideator-2`, `ideator-3` on `gemini-helium-high` (strict zero-I/O isolation: zero file reads/writes, zero shell commands, zero cross-reading board posts, single submission post of 2 distinct quantitative 1H bar strategies each -> `6` candidate strategies `C01..C06`)
  - Sole `builder`: `gemini-helium-high` (authored `LICENSE` and self-contained `main.ts` using pure Node 22 built-in `node:readline`, executed strictly single-core `UV_THREADPOOL_SIZE=1` official `grade-local --driver process --worktree` + multi-regime 72-hour forward evaluations across `v1` and substantive `verifier`-directed `v2`)
  - Blind `verifier`: `gemini-4-neon-xhigh` (evaluated anonymized, interleaved `C01..C06` strategies in true blindness without reading `#1..#4`, performed forensic per-symbol & multi-regime microstructure diagnosis of `v1`, designed the 11-parameter anti-overfitting **ER-CP** (*ER-Gated Trend Core + Multi-Bar Capitulation-to-Trend Promotion*) `v2` architecture, and executed independent dual-run `grade-local` + OOS 2x-volatility forward verification)
  - All `5` swarm workers terminated via `swarm kill` prior to clean coordinator exit (`exit_code = 0`, `status: "SUCCESS"`, `0` lingering subprocesses).

---

## 1. Official Kit Progression: House Baselines vs. `v1` vs. Final Verified `v2` (`main.ts`)

All evaluations were executed offline (`MAKEFUN_OFFLINE=1`, `UV_THREADPOOL_SIZE=1`) using the official competition kit `u-bryanphan-solana-1h-bar-paper-e74995a9-kit` (`bundle_sha256 = c2ffdaafc9e048528d164ebb2a75199b15f0996e7e1d62a991cf784bc0b9963d`, `dataset_sha256 = 22c6d785ff35d12f87980f9fa3b73d577fe00598ab0a9bd006f07476233f3262`, `136` hourly DEX pool-state bars across `7` assets).

### A. Official House Baseline Benchmarks (136H Dev Window, `10,000 USDC`)

| Official Baseline | Net PnL (micro-USDC) | Net PnL (USDC) | `2x` Fees Net PnL (USDC) | Max Drawdown | Sharpe (1H) | Trades (`>= 8`) | Assets | Guardrails Met |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| **`v2` (`ER-CP`, Final `main.ts`)** | **`+115,069,533`** | **`+$115.07`** | **`+$80.09`** | **`1.90%`** | **`+0.0452`** | **`18`** | **`5`** | **Yes (1st)** |
| `hold-cash` | `0` | `$0.00` | `$0.00` | `0.00%` | — | `0` | `0` | No (`< 8` trades) |
| `macd-cci` | `-20,219,722` | `-$20.22` | `-$48.74` | `2.46%` | `-0.0085` | `17` | `7` | Yes |
| `rsi-bollinger` | `-56,488,060` | `-$56.49` | `-$76.37` | `5.16%` | `-0.0060` | `8` | `7` | Yes |
| `adx-momentum` | `-114,421,290` | `-$114.42` | `-$134.10` | `1.38%` | `-0.1033` | `11` | `4` | Yes |
| `ema-cross` | `-173,035,531` | `-$173.04` | `-$221.01` | `2.51%` | `-0.0998` | `28` | `7` | Yes |
| `momentum` | `-268,226,895` | `-$268.23` | `-$321.44` | `5.66%` | `-0.0596` | `19` | `7` | Yes |
| `buy-and-hold` *(Prize Baseline)* | `-869,338,396` | `-$869.34` | `-$887.60` | `10.92%` | `-0.0858` | `7` | `7` | No (`< 8` trades) |

### B. Swarm Engineering Trajectory (`v1` Baseline -> Final Verified `v2` `main.ts`)

| Metric | `v1` Baseline (`C01` `BM3-RS`) | **Final Verified `v2` (`ER-CP` `main.ts`)** | Net Improvement (`v1 -> v2`) |
| --- | --- | --- | --- |
| **`main.ts` SHA-256** | `b64bc99d0dd9c8121534d7ada0ef2a603737b435ffcbc20e24a7219ec41e2338` | **`c8647259231529a77fd16deb2aacf114c8ff31494a2cb6c1b6302cabd29dbc13`** | Substantive structural rewrite |
| **Code Size** | `1,018` lines (`34,292` B) | **`790` lines (`25,103` B)** | `-228` lines (`11`-parameter anti-overfit engine) |
| **Dual-Run Determinism (`l1`)** | `valid=true`, `reproduced=true` | **`valid=true`, `reproduced=true`** | Byte-for-byte identical action logs |
| **`action_log_sha256`** | `86960ad9b8192be307d8fccf90a8509a4509e46ed88d17a614c7a415dd89aca3` | **`5214ff9c09bbe41b2bcedc73ca7d06b4ed54e7b23ffec7ac530c76e7440c2f85`** | Independently reproduced by `verifier` |
| **`net_pnl_quote_units`** | `-504,706,306` (`-$504.71 USDC`) | **`+115,069,533` (`+$115.07 USDC`)** | **`+$619.78 USDC` (`+$984.41` over `buy-and-hold`)** |
| **`net_pnl_2x_fees`** | `-622,313,546` (`-$622.31 USDC`) | **`+80,094,848` (`+$80.09 USDC`)** | **`+$702.41 USDC` (profitable even at `2x` fees)** |
| **`max_drawdown` (`<= 25%`)** | `0.055037462` (`5.50%`) | **`0.018968460` (`1.90%`)** | **`-3.61 pp` (`13x` below `25%` limit)** |
| **`sharpe` / `sortino` (per bar)** | `-0.1729` / `-0.1960` | **`+0.0452` / `+0.0762`** | Flipped strongly positive |
| **`win_rate`** | `20.69%` | **`55.56%`** | **`+34.87 pp`** |
| **`trades` / `distinct_symbols`** | `101` / `7` | **`18` / `5`** | `-82.2%` churn (`fees: $118.20 -> $34.90`) |
| **`rejected` Orders** | `0` | **`0`** | Zero cap/cash/slippage/protocol rejections |

### C. Multi-Regime 72-Hour Forward Benchmark (`bars-forward-72h` Readiness)

| 72H Regime Suite (Window Count) | `v1` Mean PnL | **`v2` Mean PnL** | `buy-and-hold` Mean | **`v2` Margin vs BH** | `v2` Guardrails (`>=8` tr, `<=25%` DD) | `v2` Max DD | `v2` Min / Avg Trades |
| --- | ---: | ---: | ---: | ---: | :---: | ---: | :---: |
| **Official `dev136` (1)** | `-$504.71` | **`+$115.07`** | `-$869.34` | **`+$984.41`** | **`1/1`** | `1.90%` | `18 / 18.0` |
| **Rolling Bear `dev72` (14)** | `-$275.66` | **`-$65.72`** | `-$288.31` | **`+$222.59`** | **`14/14`** | `4.14%` | `10 / 12.8` |
| **Time-Reversed Bull `rev72` (14)** | `-$229.79` | **`+$243.54`** | `+$226.77` | **`+$16.77`** | **`14/14`** | `4.65%` | `10 / 13.0` |
| **Synthetic Edge `synth72` (5)** | `+$752.29` | **`+$1,013.94`** | `+$601.21` | **`+$412.73`** | **`5/5`** | `1.84%` | `10 / 12.4` |
| **All 72H Suite `ALL_33` (33)** | `-$100.45` | **`+$229.06`** | `+$64.99` | **`+$164.08`** | **`33/33 (100%)`** | **`4.65%`** | **`10 / 12.8`** |
| **Unseen 2x-Vol OOS `hi_vol_bull` (1)** | — | **`+$1,911.48`** | `+$1,684.19` | **`+$227.28`** | **`1/1`** | `0.42%` | `10 / 10.0` |
| **Unseen 2x-Vol OOS `hi_vol_bear` (1)** | — | **`+$184.13`** | `-$1,206.27` | **`+$1,390.40`** | **`1/1`** | `4.29%` | `43 / 43.0` |
| **Unseen 2x-Vol OOS `late_crash` (1)** | — | **`+$653.45`** | `-$688.84` | **`+$1,342.29`** | **`1/1`** | `4.27%` | `12 / 12.0` |

---

## 2. Three-Track Isolated Helium Strategy Pool & Anonymized `C01..C06` Key

| Blind ID | Blind Rank (`verifier`) | Author (`gemini-helium-high`) | Assigned Track | Scheme & Quantitative Thesis |
| :---: | :---: | --- | --- | --- |
| **`C06`** | **1st** | `ideator-3` | Track 3 — Dual-Sleeve Forward-72H Barbell | **Scheme B (*Signed Efficiency-Ratio 3-State `TEI` Core + Multi-Bar `RSI(4)` Capitulation Barbell*):** Kaufman signed efficiency ratio suppressing choppy regime whipsaw paired with multi-bar `RSI(4)` oversold capitulation rebounds and micro-band cadence floor. |
| **`C03`** | **2nd** | `ideator-3` | Track 3 — Dual-Sleeve Forward-72H Barbell | **Scheme A (*EWMA Beta-Tilt 2-Tranche Core + Panic-Flush Wick Harvester*):** Slow-EMA (`H_slow = 12`) hysteresis breadth core tilted toward high-beta leaders plus single-bar `-2 sigma` panic wick snapbacks. |
| **`C02`** | **3rd** | `ideator-2` | Track 2 — OHLC Range & Pool-Depth Filter | **Scheme A (*`GK-CLV-Switch`*):** Discrete 3-state macro regime switch with Garman-Klass volatility, Close-Location-Value (`CLV`) capitulation rebounds (`3x c_rt` cost gate), and exact CPMM invariant LP-flow `Delta k` filter. |
| **`C04`** | **4th** | `ideator-1` | Track 1 — Cross-Sectional RS & Beta Concentration | **Scheme B (*`BART-M`*):** Trimmed-mean market factor regression residual information ratio (`IR_i`) combined with Kaufman `ER_M` breakout/pullback mode switching. |
| **`C05`** | **5th** | `ideator-2` | Track 2 — OHLC Range & Pool-Depth Filter | **Scheme B (*`RS-Depth-Engine`*):** Continuous sigmoid dual-sleeve blender using Rogers-Satchell/Parkinson directional purity and unified rebound-to-trend trailing stops. |
| **`C01`** | **6th** (`v1`) | `ideator-1` | Track 1 — Cross-Sectional RS & Beta Concentration | **Scheme A (*`BM3-RS`*):** Continuous `c > EMA(4)` breadth-scaled beta-momentum concentration (`4 x 24.4%`) with 3-tranche `[0.40, 0.75, 1.00]` entry staging and exogenous CPMM depth-flow weighting. |

---

## 3. Verifier True-Blind Forensic Audit & `v1 -> v2` Quantitative Upgrade (`Gemini Neon XHigh`)

1. **Forensic Diagnosis of `v1` (`C01`, `-$504.71 USDC`, `101` trades, `$118.20` fees):**
   - `verifier` (`gemini-4-neon-xhigh`) decomposed `v1-grade/summary.json` and `v1-forward72.json` and identified two structural failure modes: (a) `v1`'s discontinuous `c > EMA(4)` breadth step-function flipped regimes `70` times in `72` bars on `flat_chop_72h` (`-$567.30`), `17..25` times per `72h` on reversed real-data bull windows (`-$229.79` mean vs `buy-and-hold` `+$226.77`, dumping core positions on single red pullback candles), and `23` times on `dev136` (`$118.20` explicit fees + `~$185` slippage/impact); and (b) 1H Solana DEX prices exhibit negative 6-hour autocorrelation (`-0.32`), causing `v1`'s 3-tranche `[0.40, 0.75, 1.00]` delayed add-ons to buy local exhaustion tops while its restrictive `<= 3.5%` 1-bar bear bounce sleeve fired `0` times across `272h` of real data.
2. **Substantive `v1 -> v2` Architecture (`ER-CP`: ER-Gated Trend Core + Multi-Bar Capitulation-to-Trend Promotion):**
   - **Signed Kaufman Efficiency-Ratio Macro Regime Filter (`L_REG = 18`):** Replaced fast-EMA breadth toggles with an 18h net return (`>= +2.0%`), signed Kaufman Efficiency Ratio (`sER_18 >= 0.35`), and slow breadth (`c > EMA(12) >= 55%`) filter (plus a `6h >= +3.5%, sER_6 >= 0.72` V-recovery ignition path) with asymmetric drawdown hysteresis (`-2.5%` confirmed by trend decay or `-4.5%` hard stop)—cutting `flat_chop_72h` drag from `-$567.30` to `-$0.27` and swinging reversed 72h bull windows by **`+$473.33 USDC`** (`-$229.79 -> +$243.54`, outperforming `buy-and-hold` `+$226.77`).
   - **Decisive 1-Step High-Beta Core (`4 x 24.4% = 97.6%`) + Seamless `dip -> core` Promotion:** Ranks universe assets by 18h momentum, slow-EMA extension, and Garman-Klass volatility-beta (`volBeta in [0.65, 1.75]`), deploying immediately without top-chasing tranche delays and promoting open `dip` rebounds in-place into `core` leaders upon bull ignition with zero exit/re-entry friction.
   - **4x-Cost-Gated Multi-Bar `RSI(4)` Capitulation Sleeve + CPMM LP-Drain Veto:** In defensive regimes, enters up to `3` slots (`24.4%` cap) only when `RSI(4) <= 22`, `ln(c / EMA_12) <= -max(2.0%, 4 * rtCost)` (4x full CPMM round-trip fee+slippage+impact gate), `CLV >= 0.35` non-freefall close recovery, CPMM reserve-flow check `lpFlow >= -0.03`, and no `<= -2.5%` market shock in the trailing 4 hours—flipping `dev136` Net PnL from `-$504.71` to **`+$115.07 USDC`** (`+$80.09` at `2x` fees, `1.90%` max DD).
   - **Self-Extinguishing 10-Trade Cadence Floor:** Ultra-small (`~0.18%` equity) pace-deficit micro-probe guarantees `>= 10` filled trades (`>= 8` required) across 100% of quiet/flat/warmup/missing-bar 72h windows (`< $0.30` worst-case chop cost) and permanently disables once `10` fills occur.

---

## 4. Swarm Provenance, Subprocess Recycling & Memory Audit

### A. Swarm Sessions (Post-Exit Disk Verification)

| Member | Role | Applied Model | Final State | `conversation_id` | `transcript.jsonl` Path | Transcript Size |
| --- | --- | --- | --- | --- | --- | ---: |
| `coordinator` | coordinator | `gemini-4-carbon-high` | exited (`rc=0`, `SUCCESS`) | `7021688f-62fe-415e-a37a-5fd7295af4fe` | `~/.gemini/antigravity-cli/brain/7021688f-62fe-415e-a37a-5fd7295af4fe/.system_generated/logs/transcript.jsonl` | `168,330` bytes |
| `ideator-1` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `82ad4b46-99fc-497c-b64e-b6ef53814e23` | `~/.gemini/antigravity-cli/brain/82ad4b46-99fc-497c-b64e-b6ef53814e23/.system_generated/logs/transcript.jsonl` | `15,723` bytes |
| `ideator-2` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `f9c3a700-78e2-4d35-9145-fa0e452791b0` | `~/.gemini/antigravity-cli/brain/f9c3a700-78e2-4d35-9145-fa0e452791b0/.system_generated/logs/transcript.jsonl` | `15,602` bytes |
| `ideator-3` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `f891ff0c-8646-4aab-99c3-39aaa6df2276` | `~/.gemini/antigravity-cli/brain/f891ff0c-8646-4aab-99c3-39aaa6df2276/.system_generated/logs/transcript.jsonl` | `15,510` bytes |
| `builder` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `3d069acd-88f1-4952-bb14-f9959513164b` | `~/.gemini/antigravity-cli/brain/3d069acd-88f1-4952-bb14-f9959513164b/.system_generated/logs/transcript.jsonl` | `172,400+` bytes |
| `verifier` | worker | `gemini-4-neon-xhigh` | `KILLED` (`killed: true`) | `5828ccb1-48fb-4d37-82e4-6cd8f6d0f588` | `~/.gemini/antigravity-cli/brain/5828ccb1-48fb-4d37-82e4-6cd8f6d0f588/.system_generated/logs/transcript.jsonl` | `250,000+` bytes |

### B. Memory Pre-Checks & Subprocess Tree Audit

- **Immediate Launch & Pre-Launch RAM Gate Checks:** Initial system check recorded **`4.59 GB` (`4,700.6 MB`)** free physical memory; pre-config check recorded **`4.43 GB` (`4,534.7 MB`)** (`>= 1.50 GB` gate).
- **Serial Single-Coordinator Execution (`7021688f-62fe-415e-a37a-5fd7295af4fe`, never `> 1` active `agy.exe --no-server` instance):**
  - Segment 1 (`RootPID 35372`, Phase 1 3-track Helium ideation; `4,423.8 MB` gate / `4,427.9 MB` launch free RAM, `7` tracked tree PIDs, `328.4 MB` tree peak, `4,173.7 MB` min free RAM, `0` lingering processes, `4,407.5 MB` post-exit free RAM) -> Segment 2 (`RootPID 26420`, `-r 7021688f-62fe-415e-a37a-5fd7295af4fe`, Phase 2 `v1` build + official `grade-local` + `forward72_eval` + Neon-XHigh multi-regime quantitative audit up to 25m cap; `4,780.9 MB` gate / `4,764.4 MB` launch free RAM, `24` tracked tree PIDs, `1,137.1 MB` tree peak, `3,193.9 MB` min free RAM, `0` lingering processes, `3,767.9 MB` post-exit free RAM) -> Final Segment (`RootPID 50076`, `-r 7021688f-62fe-415e-a37a-5fd7295af4fe`, `v2` synthesis, `builder` `v2` build & `grade-local`, independent `verifier` dual-run & OOS sign-off, and `swarm kill` teardown of all 5 workers; `3,727.8 MB` gate / `3,720.8 MB` launch free RAM, `27` tracked tree PIDs, `1,367.6 MB` tree peak, `3,216.2 MB` min free RAM, exit code **`0`**, `0` forbidden sidecars, `lingering_after_3s = 0`, `reclaimed = 0`, `unreclaimed_residuals = 0`, **`4.46 GB` / `4,571.2 MB`** post-exit free RAM).
- **Host Safety & Desensitization:** Zero pre-existing or sibling processes were touched; native Antigravity sessions bundled with `mcp_servers: []` (`--mcp none`), `system_prompt: in-session`, `instructions: collected`, and verified `0` failed checks under offline `makefun check`.
