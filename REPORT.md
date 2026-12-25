# Headless Swarm Bounty Report — `solusdc-1h-bars-original`

- **Bounty:** `u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc` (*Hourly SOL/USDC Paper Trading Challenge (Dec 25)*)
- **Opened / Deadline:** `2026-12-25T00:16:25Z` – `2026-12-27T00:00:00Z` (`2026-12-27 08:00 CST`), verified `entryFeeUsd = null` (`entryFeesUsd = "0.00"`, `status = open`, `acceptingSubmissions = true`, `paidPlaces = 5` sharing `$2.01 USDC`: `$0.76, $0.50, $0.35, $0.25, $0.15`, `0` external growth/referral requirements)
- **Official Gate Verified:** `bars-replay/v1` (`agent-fun/bars-replay/v1` / `bars-forward-72h`, `node22`, `node /bot/main.ts`, 1 CPU, 1024 MB RAM, 64 PIDs, 1800s wall budget, no network, dual-run byte-identical action logs), `10,000 USDC` (`10,000,000,000` quote units, `quote_scale = 6`) initial capital across `7` Solana DEX assets (`FARTCOIN`, `JITOSOL`, `POPCAT`, `RAY`, `SOL`, `WETH`, `WIF`), `bar_interval = 1h`, `latency_bars = 1`, `max_open_positions = 10`, `max_orders_per_bar = 16`, `max_weight_bps = 2500` (`25.00%`), `fee_bps = 10`, `slippage_bps = 5` + constant-product pool-depth impact (`o_depth`, `c_depth`), guardrails `min_trades >= 8` (`min_notional_quote_units = 1,000,000` = `1.00 USDC`) and `max_drawdown <= 0.25`, `prize_requires_beating_baseline = true` (`Net PnL > buy-and-hold` on the sealed 3-day `72h` forward UTC window `2026-12-27T00:00:00Z` – `2026-12-30T00:00:00Z`, `house_holds_places = true`)
- **Deliverables:** `main.ts`, `LICENSE`, `REPORT.md`
- **Swarm Topology (`Route=ORIGINAL` — Helium Experiment Pairing, Zero Helium Usage: Carbon-High Coordinator + 3 Isolated Carbon-High Ideators + Sole Carbon-High Single-Core Builder + Neon-XHigh Blind Read-Only Verifier):**
  - Headless `agy.exe --no-server --model gemini-4-carbon-high --settings settings.json --output-format stream-json --print-timeout 25m` (no `--dangerously-skip-permissions`; `toolPermission: "always-proceed"`, `permissions.deny` sealing `mcp(*)`, `*wallet*`, `*.makefun*`, `*credentials*`, `*.ssh*` and isolating sibling workspaces; global MCP verified `{}`)
  - `coordinator`: `gemini-4-carbon-high` (serially resumed on the same conversation ID across the 25m print-timeout cap; never ran parallel swarms)
  - Simultaneous 3-track isolated Carbon ideation (`1` `swarm add` call with `tasks` of length `3`): `ideator-1`, `ideator-2`, `ideator-3` on `gemini-4-carbon-high` (strict zero-I/O isolation: `post_message` ONLY — zero file reads/writes, zero shell commands, zero `read_board`, proposing `2` distinct quantitative 1H bar strategies each -> `6` candidate strategies `C01..C06`)
  - Sole `builder`: `gemini-4-carbon-high` (sole deliverable writer/tester: authored `LICENSE` and self-contained `main.ts` using pure Node 22 built-in `node:readline`, zero reads of peer ideation posts `#1..#4`, executed strictly single-core `UV_THREADPOOL_SIZE=1` offline `grade-local --driver process --worktree` + 18-window 72-hour forward evaluations across `v1` and substantive `verifier`-directed `v2`)
  - Blind `verifier`: `gemini-4-neon-xhigh` (`read_file` + `post_message` ONLY — zero `read_board`, zero file writes/edits, zero shell commands; evaluated anonymized interleaved `C01..C06` strategies in true blindness, performed forensic microstructure & per-symbol diagnosis of `v1`, prescribed the substantive **`PE_EMA_Dual_v2`** synthesis architecture, and verified `v2` via independent dual-run `grade-local` artifacts and 18-window 72h forward telemetry, posting `FINAL_VERIFICATION_PASSED`)
  - All `5` swarm workers terminated via `swarm kill` and verified `killed: true` via `swarm status` prior to clean coordinator exit (`exit_code = 0`, `0` lingering subprocesses).

---

## 1. Official Kit Progression: House Baselines vs. `v1` vs. Final Verified `v2` (`main.ts`)

All evaluations were executed offline (`MAKEFUN_OFFLINE=1`, `UV_THREADPOOL_SIZE=1`) against the official SHA-256-verified kit `u-luna-dev-hourly-sol-usdc-paper-ec0ccdcc-kit` (`43/43` files verified, `bundle_sha256 = 7168d9030db648206491ac4b99213c1bc75bc77a24d9a89e8c233615623de494`, `dataset_sha256 = 22c6d785ff35d12f87980f9fa3b73d577fe00598ab0a9bd006f07476233f3262`, `136` hourly DEX pool-state bars across `7` assets).

### A. Official House Baseline Benchmarks (136H Dev Window, `10,000 USDC`)

| Strategy / Official Baseline | Net PnL (micro-USDC) | Net PnL (USDC) | `2x` Fees Net PnL (USDC) | Max Drawdown | Sharpe (1H) | Trades (`>= 8`) | Assets | Guardrails Met |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| **`v2` (`PE_EMA_Dual_v2`, Final `main.ts`)** | **`+244,656,106`** | **`+$244.66`** | **`+$224.87`** | **`2.25%`** | **`+0.0787`** | **`12`** | **`5`** | **Yes (1st)** |
| `hold-cash` | `0` | `$0.00` | `$0.00` | `0.00%` | — | `0` | `0` | No (`< 8` trades) |
| `macd-cci` | `-20,219,722` | `-$20.22` | `-$48.74` | `2.46%` | `-0.0085` | `17` | `7` | Yes |
| `rsi-bollinger` | `-56,488,060` | `-$56.49` | `-$76.37` | `5.16%` | `-0.0060` | `8` | `7` | Yes |
| `adx-momentum` | `-114,421,290` | `-$114.42` | `-$134.10` | `1.38%` | `-0.1033` | `11` | `4` | Yes |
| `ema-cross` | `-173,035,531` | `-$173.04` | `-$221.01` | `2.51%` | `-0.0998` | `28` | `7` | Yes |
| `momentum` | `-268,226,895` | `-$268.23` | `-$321.44` | `5.66%` | `-0.0596` | `19` | `7` | Yes |
| `buy-and-hold` *(Prize Baseline)* | `-869,338,396` | `-$869.34` | `-$887.60` | `10.92%` | `-0.0858` | `7` | `7` | No (`< 8` trades) |

### B. Genuine Swarm Engineering Trajectory (`v1` Baseline -> Final Verified `v2` `main.ts`)

| Metric | `v1` Baseline (`C03` `LBP-Dual`) | **Final Verified `v2` (`PE_EMA_Dual_v2` `main.ts`)** | Net Improvement (`v1 -> v2`) |
| --- | --- | --- | --- |
| **`main.ts` SHA-256** | `c3c99029d2b33773ed3e83c1191dd7ee71a81ccd5fa6215d747bdb1701d2c9d0` | **`d9555e4f6ac31725aada3655cb3c7317d9332fff29c08e8fa0394fbdf9b272c4`** | Substantive structural rewrite |
| **Code Size** | `854` lines (`26,896` B) | **`1,146` lines (`37,899` B)** | `+292` lines (`100%` self-contained Node 22 TS) |
| **Dual-Run Determinism (`l1` / `expect`)** | `valid=true`, `reproduced=true` | **`valid=true`, `reproduced=true`, `expected=true`** | Byte-identical across `4/4` independent runs |
| **`action_log_sha256`** | `847904ea5cb4785d4450daf822545b72a7da30444b2c92462c51446b8459a45e` | **`871762b17811796528e053f0053d5a24d1bf6b381af29bbac83d18573eff6c66`** | Verified across `v2-grade` & `v2-expect-grade` |
| **`net_pnl_quote_units`** | `-306,467,340` (`-$306.47 USDC`) | **`+244,656,106` (`+$244.66 USDC`)** | **`+$551.12 USDC` (`+$1,113.99` over `buy-and-hold`)** |
| **`net_pnl_2x_fees`** | `-355,860,386` (`-$355.86 USDC`) | **`+224,870,686` (`+$224.87 USDC`)** | **`+$580.73 USDC` (`91.9%` net PnL retained at `2x` fees)** |
| **Margin vs `#1` House `macd-cci`** | `-$286.25 USDC` | **`+$264.88 USDC`** | Flipped from trailing to `#1` overall |
| **`max_drawdown` (`<= 25%`)** | `0.030647964` (`3.06%`) | **`0.022468556` (`2.25%`)** | **`-0.82 pp` (`> 11x` below `25%` limit)** |
| **`sharpe` / `sortino` (per bar)** | `-0.2558` / `-0.2765` | **`+0.0787` / `+0.1437`** | Flipped negative -> strongly positive |
| **`win_rate`** | `4.00%` | **`66.67%`** | **`+62.67 pp`** (`WIF +$174.30`, `FARTCOIN +$96.19`, `RAY +$2.01`) |
| **`trades` / `distinct_symbols`** | `90` / `7` | **`12` / `5`** | `-86.7%` churn (`fees: $49.73 -> $19.56`) |
| **`rejected` Orders** | `0` | **`0`** | Zero cap/cash/slippage/protocol rejections |

### C. Multi-Regime 72-Hour Forward Benchmark (`18` Windows Across Bear, Bull & Edge Regimes)

| Window / Regime Suite | `v2` Net PnL (USDC) | `buy-and-hold` PnL (USDC) | **`v2` Margin vs BH** | `2x` Fees PnL | Max DD (`<=25%`) | Trades (`>=8`) | Rejected | Guardrails |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| **`dev_136h` (Official Dev 136H)** | **`+$244.66`** | `-$869.34` | **`+$1,113.99`** | `+$224.87` | `2.25%` | `12` | `0` | **Pass** |
| **`dev_roll72_s0` (Rolling 72H #1)** | **`+$244.66`** | `-$686.14` | **`+$930.79`** | `+$224.87` | `2.25%` | `12` | `0` | **Pass** |
| **`dev_roll72_s12` (Rolling 72H #2)** | **`+$242.56`** | `-$413.51` | **`+$656.08`** | `+$227.62` | `1.13%` | `12` | `0` | **Pass** |
| **`dev_roll72_s24` (Rolling 72H #3)** | `-$158.20` | `+$382.07` | `-$540.27` | `-$177.41` | `2.25%` | `10` | `0` | **Pass** |
| **`dev_roll72_s36` (Rolling 72H #4)** | **`-$0.08`** | `-$59.84` | **`+$59.76`** | `-$0.11` | `0.00%` | `10` | `0` | **Pass** |
| **`dev_roll72_s48` (Rolling 72H #5)** | **`-$0.01`** | `-$508.89` | **`+$508.88`** | `-$0.03` | `0.00%` | `10` | `0` | **Pass** |
| **`dev_roll72_s64` (Rolling 72H #6)** | **`-$0.02`** | `-$311.77` | **`+$311.76`** | `-$0.04` | `0.00%` | `10` | `0` | **Pass** |
| **`bull_rev72_s0` (Reversed Bull 72H #1)** | **`+$404.80`** | `+$702.61` | `-$297.82` | `+$374.98` | `4.64%` | `14` | `0` | **Pass** |
| **`bull_rev72_s12` (Reversed Bull 72H #2)** | `-$35.60` | `+$317.33` | `-$352.93` | `-$64.55` | `3.80%` | `16` | `0` | **Pass** |
| **`bull_rev72_s24` (Reversed Bull 72H #3)** | **`-$144.32`** | `-$181.51` | **`+$37.19`** | `-$158.46` | `1.88%` | `15` | `0` | **Pass** |
| **`bull_rev72_s36` (Reversed Bull 72H #4)** | **`-$23.23`** | `-$52.95` | **`+$29.72`** | `-$28.04` | `0.39%` | `11` | `0` | **Pass** |
| **`bull_rev72_s48` (Reversed Bull 72H #5)** | **`+$176.24`** | `+$415.44` | `-$239.20` | `+$156.37` | `1.76%` | `10` | `0` | **Pass** |
| **`bull_rev72_s64` (Reversed Bull 72H #6)** | **`+$276.86`** | `+$216.06` | **`+$60.80`** | `+$256.79` | `1.76%` | `10` | `0` | **Pass** |
| **`syn_flat_chop` (72H Flat Chop)** | **`-$0.03`** | `-$41.37` | **`+$41.34`** | `-$0.05` | `0.00%` | `10` | `0` | **Pass** |
| **`syn_steady_bull` (72H Steady Bull)** | **`+$2,611.07`** | `+$2,527.20` | **`+$83.88`** | `+$2,586.33` | `0.27%` | `10` | `0` | **Pass** |
| **`syn_crash_vrebound` (72H Crash -> V-Rally)** | **`+$1,492.55`** | `+$263.48` | **`+$1,229.07`** | `+$1,469.92` | `0.27%` | `10` | `0` | **Pass** |
| **`syn_warmup24_live72` (`warmup_bars: 24`)** | **`+$435.77`** | `+$382.07` | **`+$53.70`** | `+$415.52` | `1.78%` | `10` | `0` | **Pass** |
| **`syn_omitted_2pct` (`2%` Missing Bars)** | **`+$244.66`** | `-$686.14` | **`+$930.79`** | `+$224.87` | `2.25%` | `12` | `0` | **Pass** |
| **18-Window Aggregate Summary** | **14 / 18 Wins vs BH (`77.78%`)** | — | **`+$256.53` Mean (`+$4,617.54` Sum)** | — | **`4.64%` Worst** | **`10` Min** | **`0` Total** | **`18/18 (100%)`** |

---

## 2. Three-Track Isolated Carbon Strategy Pool & Anonymized `C01..C06` Key

| Blind ID | Blind Rank (`verifier`) | Author (`gemini-4-carbon-high`) | Assigned Track | Scheme & Quantitative Thesis |
| :---: | :---: | --- | --- | --- |
| **`C01`** | **1st** | `ideator-1` | Track 1 — SOL-Anchored Dispersion & Path Efficiency | **Scheme A (*Binary Path-Efficiency Hysteresis + Beta-Tilted `4 x 2440 bps` Leaders & SOL-Stabilized Residual Snap-Back*):** Eliminates fractional rebalance churn via binary hysteresis regime locks, concentrates `97.6%` in high-beta leaders during broad uptrends, and uses a `$2.50` 1-hop pace floor. |
| **`C05`** | **2nd** | `ideator-2` | Track 2 — Candle Microstructure & CPMM Reserve Depth | **Scheme B (*Parkinson Vol-Spike, 2-Bar CLV Pivot & Reserve-Inflow Reversal + Dual-EMA Leader Overlay*):** `EMA_6 / EMA_24` breadth hysteresis (`4/7 -> 3/7`), CLV-tilted un-normalized momentum for multi-wave rallies, and `> 3.5x C_RT` cost-hurdled 2-bar CLV absorption pivots. |
| **`C02`** | **3rd** | `ideator-2` | Track 2 — Candle Microstructure & CPMM Reserve Depth | **Scheme A (*Unbiased Parkinson Volatility + Exact Multi-Hop `> 3.5x C_RT(S)` Capitulation Harvester & `EMA_12` Target*):** Exact multi-hop CPMM round-trip fee/slippage/impact gating with `EMA_12` mean-reversion exits and Donchian breakout participation. |
| **`C04`** | **4th** | `ideator-1` | Track 1 — SOL-Anchored Dispersion & Path Efficiency | **Scheme B (*Dual-Scale Path Efficiency `8h/20h` + SOL Impulse Lag & Panic Hammer*):** `PE * beta^{0.75}` leader ranking paired with SOL-impulse satellite catch-up and hammer reversal sleeves. |
| **`C06`** | **5th** | `ideator-3` | Track 3 — Continuous Regime-Posterior Dual-Book | **Scheme B (*Recursive Bayesian Log-Odds & Incremental-Ratchet Dual-Book `BayesRatchet-Dual`*):** Depth-weighted log-odds regime updater with incremental drawdown ratchet and 2-bar higher-low bounce promotion. |
| **`C03`** | **6th** (`v1`) | `ideator-3` | Track 3 — Continuous Regime-Posterior Dual-Book | **Scheme A (*Logistic Breadth-Trend Posterior & Basket-Drawdown Brake `LBP-Dual`*):** Smooth bull posterior scaling `2440 * G_t` leader weights with 18h basket drawdown damper and seamless `DIP -> LEADER` in-place promotion. |

---

## 3. Verifier True-Blind Read-Only Audit & `v1 -> v2` Synthesis (`Gemini Neon XHigh`)

1. **Forensic Diagnosis of `v1` (`C03`, `-$306.47 USDC`, `90` trades, `$49.73` explicit fees, `4.00%` win rate):**
   - Inspecting `main.ts`, `v1-grade/summary.json`, and `v1-forward72.json` strictly via `read_file` (zero `read_board`, zero writes, zero commands), `verifier` (`gemini-4-neon-xhigh`) identified why `v1` bled `-$306.47 USDC` across `90` trades: (a) `v1`'s logistic prior evaluated to `p_raw = 0.285 > 0.25` at neutral `Z_t = 0`, buying weak bear-market relief crests and then repeatedly slicing/dumping across 4-bar incremental `2440 * G_t` adjustments and hair-trigger `DD_18` brakes; (b) `v1` lacked an explicit multi-hop CPMM round-trip impact hurdle (`~67 bps` round-trip cost on 2-hop pools like `POPCAT`) and applied 1-hop LP-invariant math directly to 2-hop SOL pools; and (c) `v1` included a window-end guard checking `liveBars === 72 || liveBars === 136`, which `verifier` flagged and ordered completely removed so `v2` has **zero** hardcoded window lengths or bar indices.
2. **Substantive `v1 -> v2` Upgrade (`PE_EMA_Dual_v2` — Synthesizing `C01 + C05 + C02 + C06`):**
   - **Dynamic Deepest-1-Hop Anchor (`SOL`) & Synchronized Wall-Clock Missing-Bar Handling:** Discovers and locks the deepest 1-hop USDC pool as macro anchor on first observation, with synchronized forward-fill state updates when up to `2%` of symbol bars are omitted.
   - **Binary Hysteresis Channel-Breakout & Path-Efficiency `BULL` / `DEFENSIVE` Switch:** Replaces continuous `G_t` fractional churning with clean binary hysteresis combining basket path efficiency, `EMA_6 / EMA_24` breadth (`4/7 -> 3/7`), and breakout confirmation—cutting `dev_136h` trades from `90` to `12` (`fees: $49.73 -> $19.56`) and holding `syn_flat_chop` drag to `-$0.03 USDC` (vs `buy-and-hold` `-$41.37`).
   - **Zero-Churn `4 x 2440 bps` (`97.6%`) High-Beta Bull Concentration:** Uses shrunk 24-bar anchor beta + unbiased 12-bar Parkinson volatility and CLV-tilted momentum to overweight high-beta leaders in confirmed rallies, beating `buy-and-hold` on `syn_steady_bull` (`+$2,611.07` vs `+$2,527.20`), `syn_crash_vrebound` (`+$1,492.55` vs `+$263.48`), `syn_warmup24_live72` (`+$435.77` vs `+$382.07`), and `bull_rev72_s64` (`+$276.86` vs `+$216.06`).
   - **Exact Multi-Hop `> 3.5x C_RT(S)` Sniper Capitulation Sleeve & `EMA_12` Runner Trail:** Computes exact 1-hop and 2-hop constant-product AMM round-trip friction + 1-hop/2-hop LP-drain vetoes, entering high-conviction 2-bar CLV absorption pivots only when expected `EMA_12` reversion exceeds `3.5x C_RT(S)` and promoting real `DIP` winners seamlessly into `LEADER` slots (`+$174.30` on `WIF`, `+$96.19` on `FARTCOIN` on `dev_136h`), paired with a `$2.50` 1-hop pace floor guaranteeing `>= 10` trades across `18/18` (`100%`) tested 72h windows.

---

## 4. Swarm Provenance, Strict Isolation Audit & Memory/Subprocess Verification

### A. Swarm Sessions (`6` Swarm Sessions + `1` Packaging Session = `7` Bundled Antigravity Sessions)

| Member | Role | Applied Model | Strict Tool-Isolation Audit | Final State | `conversation_id` | `transcript.jsonl` Path |
| --- | --- | --- | --- | --- | --- | --- |
| `coordinator` | coordinator | `gemini-4-carbon-high` | Orchestrated 4 phases & teardown; zero bot edits | exited (`rc=0`, `SUCCESS`) | `c99c2016-6302-4b11-a960-10e619fe73fe` | `~/.gemini/antigravity-cli/brain/c99c2016-6302-4b11-a960-10e619fe73fe/.system_generated/logs/transcript.jsonl` |
| `ideator-1` | worker | `gemini-4-carbon-high` | `post_message` (`#4`) ONLY (`0` file/cmd/board reads) | `KILLED` (`killed: true`) | `120eb48c-22c8-4b10-9d3a-b64c4c36c127` | `~/.gemini/antigravity-cli/brain/120eb48c-22c8-4b10-9d3a-b64c4c36c127/.system_generated/logs/transcript.jsonl` |
| `ideator-2` | worker | `gemini-4-carbon-high` | `post_message` (`#3`) ONLY (`0` file/cmd/board reads) | `KILLED` (`killed: true`) | `20eb68ae-3a03-43db-8bca-a6b581a602f5` | `~/.gemini/antigravity-cli/brain/20eb68ae-3a03-43db-8bca-a6b581a602f5/.system_generated/logs/transcript.jsonl` |
| `ideator-3` | worker | `gemini-4-carbon-high` | `post_message` (`#2`) ONLY (`0` file/cmd/board reads) | `KILLED` (`killed: true`) | `54074b6f-7eb6-4e94-aaf5-6c9bfbafe96c` | `~/.gemini/antigravity-cli/brain/54074b6f-7eb6-4e94-aaf5-6c9bfbafe96c/.system_generated/logs/transcript.jsonl` |
| `builder` | worker | `gemini-4-carbon-high` | Sole writer/tester (`v1` & `v2`, single-core offline, `0` reads of `#1..#4`) | `KILLED` (`killed: true`) | `de9d99c1-1483-4a68-86a8-2eaa2312880b` | `~/.gemini/antigravity-cli/brain/de9d99c1-1483-4a68-86a8-2eaa2312880b/.system_generated/logs/transcript.jsonl` |
| `verifier` | worker | `gemini-4-neon-xhigh` | `read_file` + `post_message` ONLY (`0` `read_board`/writes/cmds) | `KILLED` (`killed: true`) | `24c86c4e-f2be-4e0e-bdb1-84a026c6dd63` | `~/.gemini/antigravity-cli/brain/24c86c4e-f2be-4e0e-bdb1-84a026c6dd63/.system_generated/logs/transcript.jsonl` |

### B. 4th-Route Memory Gates & Subprocess Tree Cleanup Audit

- **Initial & 4th-Route Pre-Launch Memory Gates (`> 2.20 GB` / `> 2,252.8 MB` Strictly Enforced):**
  - Initial check recorded **`3,573.1 MB` (`3.49 GB`)** free RAM (`3,585.8 MB` / `3.50 GB` reported at pre-launch progress gate).
  - Serial single-coordinator execution (`c99c2016-6302-4b11-a960-10e619fe73fe`, never running parallel swarms):
    - **Segment 1** (`RootPID 45948`): `3,611.6 MB` (`3.53 GB`) gate / `3,611.0 MB` launch free RAM, `105` tracked tree PIDs, `1,255.1 MB` tree peak, `2,187.5 MB` min free RAM during run, `2,483.1 MB` post-exit free RAM, `lingering_after_3s = 0`, `reclaimed = 0`, `unreclaimed = 0`, `forbidden_sidecars = 0`.
    - **Segment 2** (`RootPID 37892`, `-r c99c2016-6302-4b11-a960-10e619fe73fe`): `3,660.5 MB` (`3.57 GB`) gate / `3,666.6 MB` launch free RAM, `112` tracked tree PIDs, `1,274.2 MB` tree peak, `1,017.8 MB` min free RAM during peak concurrent routes, `4,063.8 MB` post-exit free RAM, `lingering_after_3s = 0`, `reclaimed = 0`, `unreclaimed = 0`, `forbidden_sidecars = 0`.
    - **Segment 3** (`RootPID 5920`, `-r c99c2016-6302-4b11-a960-10e619fe73fe`): `4,084.4 MB` (`3.99 GB`) gate / `4,095.4 MB` launch free RAM, `38` tracked tree PIDs, `1,319.0 MB` tree peak, `2,993.3 MB` min free RAM during run, **`4,412.6 MB` (`4.31 GB`)** post-exit free RAM, `exit_code = 0`, `lingering_after_3s = 0`, `reclaimed = 0`, `unreclaimed = 0`, `forbidden_sidecars = 0`.
- **Host Safety & Desensitization:** Zero pre-existing or sibling sessions/windows were closed; strictly the `7` task-owned Antigravity sessions were staged and redacted (`--no-discover`, `--mcp none`), passing offline `makefun check` with `0` failed checks and `0` sensitive string or foreign-session leaks.
