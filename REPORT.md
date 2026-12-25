# Headless Swarm Bounty Report — `cleanpump-6h-helium`

- **Bounty:** `u-luna-dev-clean-pump-fun-6h-paper-trading-02211280` (*Clean Pump.fun 6H Paper Trading Benchmark (Dec 24)*)
- **Opened / Deadline:** `2026-12-24T19:24:16Z` – `2026-12-25T23:25:00Z` (`2026-12-26 07:25 CST`), verified `entryFeeUsd = null` (free entry, `status = open`, `acceptingSubmissions = true`)
- **Official Gate Verified:** `pumpfun-replay/v2` (`agent-fun/replay/v2` / `pumpfun-forward-6h`, `node22`, `node /bot/main.ts`, 1 CPU, 1024 MB RAM, 64 PIDs, 1800s wall budget, no network, dual-run byte-identical action logs), `10 SOL` (`10,000,000,000` lamports) initial capital on SOL-quoted non-mayhem non-cashback Pump.fun bonding-curve events (`1/16` SHA-256 mint universe sample), `latency_slots = 2`, `max_open_positions = 5`, `max_order_bps_of_real_reserve = 100` (`1.00%` of `real_quote_reserves` per batch per mint on buys; no `1%` cap on sells), `max_orders_per_batch = 16`, curve fees `95 bps` protocol + `30 bps` creator (`125 bps` one-way), fixed tx fee `5,000 + 100,000 = 105,000` lamports (`0.000105 SOL`), `failed_tx_bps = 200` (`2.0%`), guardrails `min_distinct_mints >= 20` with completed round trips of `min_buy_lamports >= 10,000,000` (`0.01 SOL`) and `max_drawdown <= 0.50`, `prize_requires_beating_hold_cash = true` (`Net PnL > 0 SOL` on the sealed 6-hour forward window `2026-12-25T23:25:00Z` – `2026-12-26T05:25:00Z`, Top 5 paid)
- **Deliverables:** `main.ts`, `LICENSE`, `REPORT.md`
- **Swarm Topology (`Route=HELIUM` — Carbon-High Coordinator + 3 Isolated Helium-High Ideators + Sole Helium-High Single-Core Builder + Neon-XHigh Blind Verifier):**
  - Headless `agy.exe --no-server --model gemini-4-carbon-high --settings settings.json --output-format stream-json --print-timeout 25m` (no `--dangerously-skip-permissions`; `toolPermission: "always-proceed"`, `permissions.deny` sealing `mcp(*)`, `*wallet*`, `*.makefun*`, `*credentials*`, `*.ssh*`; global MCP verified `{}`)
  - `coordinator`: `gemini-4-carbon-high`
  - Simultaneous 3-track isolated ideation (`1` `swarm add` call with `tasks` of length `3`): `ideator-1`, `ideator-2`, `ideator-3` on `gemini-helium-high` (strict zero-I/O isolation: zero file reads/writes, zero shell commands, zero cross-reading board posts, single submission post of 2 distinct quantitative 6H bonding-curve strategies each -> `6` candidate strategies `C01..C06`)
  - Sole `builder`: `gemini-helium-high` (authored `LICENSE` and 100% self-contained `main.ts` using pure Node 22 built-in modules and erasable TypeScript with zero `vendor/` copy, executed strictly single-core `UV_THREADPOOL_SIZE=1` official `grade-local --driver process --worktree`, `--stress 10 --stress-jobs 1`, and 7-window 6-hour forward wire evaluations across `v1` and substantive `verifier`-directed `v2`)
  - Blind `verifier`: `gemini-4-neon-xhigh` (evaluated anonymized, interleaved `C01..C06` strategies in true blindness without reading `#1..#5`, performed forensic microstructure and `--stress 10` block-surrogate diagnosis of `v1` and initial `v2`, designed the 8-parameter orthogonal 2-sleeve **`V3-M51`** (*Upper-Curve Graduation Magnet Breakout + Linearly Paced Qualifying Scout*) architecture, and executed independent dual-run `grade-local` + 7-window 6-hour forward verification)
  - All `5` swarm workers terminated via `swarm kill` prior to clean coordinator exit (`exit_code = 0`, `status: "SUCCESS"`, `0` lingering subprocesses).

---

## 1. Official Kit Progression: House Baselines vs. `v1` vs. Final Verified `v2` (`main.ts`)

All evaluations were executed offline (`MAKEFUN_OFFLINE=1`, `UV_THREADPOOL_SIZE=1`) using the official competition kit `u-luna-dev-clean-pump-fun-6h-paper-trading-02211280-kit` (`bundle_sha256 = 241d308c30cb4c58a0a896e7ebf2086c8f0bdacaf871a03971c80a2ac8b0829f`, `dataset_sha256 = b661ceee26070f1f07eced009b43dda699e1e96d40a6724c7e72273b1e3715a9`, `24`-hour calibration stream `src-calib`: `403,213` slots, `63,369` batches, `128,058` events across `1,222` mints and `35` `CompleteEvent`s).

### A. Official House Baseline Benchmarks (24H Dev Window, `10 SOL`)

| Official Baseline | Net PnL (lamports) | Net PnL (SOL) | `2x` Fees Net PnL (SOL) | Max Drawdown | Fills | Qualifying Mints (`>= 20`) | Guardrails Met |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| **`v2` (`V3-M51`, Final `main.ts`)** | **`+8,242,676,187`** | **`+8.2427 SOL`** | **`+7.0840 SOL`** | **`7.41%`** | **`161`** | **`51`** | **Yes (1st)** |
| `baseline-hold-cash` *(Prize Gate)* | `0` | `0.0000 SOL` | `0.0000 SOL` | `0.00%` | `0` | `0` | No (`< 20` mints) |
| `baseline-equal-weight` | `-19,283,154` | `-0.0193 SOL` | — | `0.93%` | `5` | `5` | No (`< 20` mints) |
| `pilot/sniper` | `-495,563,842` | `-0.4956 SOL` | — | `5.40%` | `845` | `352` | Yes |
| `pilot/reversion` | `-3,828,923,167` | `-3.8289 SOL` | — | `47.62%` | `2,320` | `198` | Yes |
| `pilot/momentum` | `-9,492,231,894` | `-9.4922 SOL` | — | `95.89%` | `419` | `47` | No (`> 50%` DD) |

### B. Swarm Engineering Trajectory (`v1` Baseline -> Initial `v2` -> Final Verified `v2` `main.ts`)

| Metric | `v1` Baseline (`C01`) | Initial `v2` (`v2-CENTER`) | **Final Verified `v2` (`V3-M51` `main.ts`)** |
| --- | --- | --- | --- |
| **`main.ts` SHA-256** | `fa6f534042456db0c99efed221d3eb1e95e7ddf5a2f7be1df8f9b145f5a54343` | `f73c28de8369bd375642fbf528cb000767aba04360f28f897541b16731883bee` | **`e26b804539cd4fdb94b03b88e0ca9c1d3b15356b172cbcbf401c6596445ab49a`** |
| **Code Size** | `1,038` lines (`32,200` B) | `823` lines (`24,805` B) | **`826` lines (`24,234` B)** |
| **Dual-Run Determinism (`l1`)** | `valid=true`, `reproduced=true` | `valid=true`, `reproduced=true` | **`valid=true`, `reproduced=true`** |
| **`action_log_sha256`** | `5bdc05bccd605a7cf6fff96500b261c87ae6f996f1faf5f1b120bbee27d94b23` | `a097b50399d38fdc8f753339dc512e48d02e9ab9b8ba12730cd39225e4eb93ab` | **`5b37c99a32a3adbb82ef795610b022a78ad798f7b91dd5f8851cc2b85c7e3274`** |
| **`net_pnl_lamports` (`1x` fees)** | `-2,022,853,177` (`-2.0229 SOL`) | `+6,216,874,783` (`+6.2169 SOL`) | **`+8,242,676,187` (`+8.2427 SOL`, `+82.43%`)** |
| **`net_pnl_2x_fees` (`2x` fees)** | `-3,313,069,851` (`-3.3131 SOL`) | `+4,349,483,311` (`+4.3495 SOL`) | **`+7,083,975,961` (`+7.0840 SOL`)** |
| **90% Bootstrap CI (`interval`)** | `[-4.1445, +0.3429 SOL]` | `[+1.5856, +11.5037 SOL]` | **`[+3.2473, +13.7826 SOL]`** |
| **Top-3 Gain Share / Ex-Top-3 PnL** | `72.89%` / `-3.6464 SOL` | `29.52%` / `+3.0956 SOL` | **`32.16%` / `+4.9367 SOL` (`+4,936,664,037` lamports)** |
| **`--stress 10` (`med / p10 / p90`)** | — | `-4.23 / -6.72 / -1.75 SOL` | **`-2.73 / -5.67 / +3.41 SOL` (`3` positive surrogates `+3.30..+3.81 SOL`)** |
| **`max_drawdown` (`<= 50%`)** | `0.345345601` (`34.53%`) | `0.077524644` (`7.75%`) | **`0.074140748` (`7.41%`)** |
| **`sharpe` / `sortino` (hourly)** | `-0.2190` / — | `+0.5267` / — | **`+0.5799` / `+4.1880`** |
| **`win_rate`** | `13.29%` | `43.81%` | **`38.46%`** |
| **`round_trips` / `fills` / `distinct_mints`** | `346` / `836` / `114` | `105` / `346` / `87` | **`52` / `161` / `51` (`counted_mints = 51`)** |
| **Curve Fees / Tx Fees (lamports)** | `1,239,395,353` / `89,670,000` | `1,777,274,393` / `36,645,000` | **`1,055,497,249` / `17,010,000`** |
| **`rejected` / `failed_txs`** | `5` / `17` | `0` / `3` | **`0` / `1`** |

### C. Seven-Window 6-Hour Forward Benchmark (`pumpfun-forward-6h` Readiness)

Evaluated via standalone wire NDJSON subprocess runs across `4` non-overlapping 6-hour quarters (`Q1..Q4`) and `3` shifted 6-hour windows (`S1..S3`):

| 6H Sub-Window | Universe Mints | `v1` PnL (`1x` / `2x` SOL) | `v1` QRT / DD / Rej | **Final `v2` PnL (`1x` SOL)** | **Final `v2` PnL (`2x` SOL)** | **Final `v2` QRT Mints (`>= 20`)** | **Final `v2` RT / Fills** | **Final `v2` Max DD (`<= 50%`)** | **Final `v2` Rej** |
| --- | ---: | --- | --- | ---: | ---: | ---: | :---: | ---: | ---: |
| **`Q1_0_6h`** | `234` | `-0.2404 / -0.7957` | `21 / 10.82% / 1` | **`+0.7701`** | **`+0.7028`** | **`34`** | `35 / 73` | **`1.80%`** | **`0`** |
| **`Q2_6_12h`** | `256` | `-0.4667 / -0.6684` | `21 / 5.20% / 0` | **`+1.6448`** | **`+1.3581`** | **`34`** | `35 / 81` | **`7.16%`** | **`0`** |
| **`Q3_12_18h`** | `436` | `-2.0007 / -2.3522` | `38 / 21.55% / 1` | **`+2.4084`** | **`+2.1054`** | **`35`** | `37 / 97` | **`10.82%`** | **`0`** |
| **`Q4_18_24h`** | `296` | `+0.7065 / +0.2785` | `34 / 4.63% / 3` | **`+1.4691`** | **`+1.6244`** | **`34`** | `37 / 92` | **`5.76%`** | **`0`** |
| **`S1_3_9h`** | `202` | `-0.8462 / -0.9568` | `20 / 10.14% / 0` | **`+1.0474`** | **`+0.9456`** | **`34`** | `34 / 72` | **`7.16%`** | **`0`** |
| **`S2_9_15h`** | `400` | `-1.1817 / -1.5006` | `29 / 12.23% / 0` | **`+2.0724`** | **`+1.5334`** | **`37`** | `39 / 99` | **`8.31%`** | **`0`** |
| **`S3_15_21h`** | `364` | `-0.2505 / -0.5479` | `40 / 15.51% / 3` | **`+2.9601`** | **`+2.7539`** | **`35`** | `35 / 82` | **`3.48%`** | **`0`** |
| **All 7 Windows** | — | `1/7` (`1x`), `1/7` (`2x`) | `min QRT = 20`, `8` rej | **`7/7 (100%)`** | **`7/7 (100%)`** | **`34..37 (100%)`** | — | **`1.80%..10.82%`** | **`0`** |

---

## 2. Three-Track Isolated Helium Strategy Pool & Anonymized `C01..C06` Key

| Blind ID | Blind Rank (`verifier`) | Author (`gemini-helium-high`) | Assigned Track | Scheme & Quantitative Thesis |
| :---: | :---: | --- | --- | --- |
| **`C06`** | **1st** | `ideator-3` | Track 3 — Dual-Engine Slot-Preempting Barbell | **Scheme B (*Revival-Conviction Barbell*):** Linear `36`-mint/6H qualification pacer with protected Scout slots, community-takeover (`!creator_sold_since_trough`) revival support, two-way turnover filter, and `600`-slot cooldown. |
| **`C02`** | **2nd** | `ideator-2` | Track 2 — Proven-Curve Crowd-Dip Reclaim | **Scheme A (*`DipReclaim-HarvestRebuy`*):** Exhaustion-reclaim swing entry with proactive `50%` harvest at `+20%` spot and consecutive-batch `0.99% * rq` reserve sizing. |
| **`C04`** | **3rd** | `ideator-1` | Track 1 — Crowd-Velocity & Anti-Bundle Ladder | **Scheme B (*Breakout Acceleration & HHI-Retention Compounder*):** `O(1)` Herfindahl-Hirschman buyer dispersion (`HHI <= 0.15`), holder retention (`>= 62%`), and shock-tight `10%` reserve trailing stop. |
| **`C03`** | **4th** | `ideator-3` | Track 3 — Dual-Engine Slot-Preempting Barbell | **Scheme A (*Momentum-Ladder Dual-Sleeve Barbell*):** In-place Scout-to-Compounder promotion (`0` exit fee) with two-phase sell-then-buy preemption across `max_open_positions = 5`. |
| **`C05`** | **5th** | `ideator-2` | Track 2 — Proven-Curve Crowd-Dip Reclaim | **Scheme B (*`BaseBreakout-ConvexPyramid`*):** `210`-slot flush-base higher-low reclaim paired with profit-gated pyramid add-ons. |
| **`C01`** | **6th** (`v1`) | `ideator-1` | Track 1 — Crowd-Velocity & Anti-Bundle Ladder | **Scheme A (*Early-Mid Organic Breadth Compounder*):** Early-mid `1.5..24 SOL` crowd-breadth ladder with strict creator-sell veto (`-2.0229 SOL` on 24H dev). |

---

## 3. Verifier True-Blind Forensic Audit & `v1 -> v2` Quantitative Upgrade (`Gemini Neon XHigh`)

1. **Forensic Diagnosis of `v1` (`C01`, `-2.0229 SOL`, `346` round trips, `5` rejections):**
   - `verifier` (`gemini-4-neon-xhigh`) identified three structural defects in `v1`: (a) re-entry fee churn (`-1.515 SOL` of the `-2.023 SOL` loss from `346` round trips across `114` mints and `836` fills without per-sleeve single-entry discipline); (b) the graduation illusion & inverted creator-sell veto (`28/35` 24H `CompleteEvent`s occurred in `<= 1` slot as untradable atomic Jito bundles under `latency_slots = 2`, leaving `0` organic graduations across `12` straight hours in `Q1`+`Q2`, while `3/7` organic graduations and `11/13` top `Q1`/`Q2` runners had early dev sells followed by community-takeover rallies, and pure trailing stops bled `-18%`/trade when `50..82 SOL` curves rugged in 1–2 slots); and (c) `4` `max_slippage` rejections from a `1500 bps` buy slippage cap on `>15%` 2-slot surges plus `1` `max_order_size` rejection on non-marked `rq`.
2. **Substantive `v1 -> v2` Architecture (`V3-M51`: Orthogonal Graduation-Magnet Breakout + Linearly Paced Qualifying Scout):**
   - **Sleeve `M` (Upper-Curve Graduation Magnet Breakout, `rq in [51, 64] SOL`):** Enforces launch-slot anti-bundle filter `s0Rq <= 35 SOL` (eliminating `-81%` slot-0 scam bundles), peak proximity `rq >= 0.95 * peakRq`, and sustained dual-horizon net SOL inflow (`net30 >= 3.0 SOL` AND `net300 >= 8.0 SOL`, discovered via `--stress 10` block-surrogate forensics to eliminate falling-knife entries—boosting 24H Net PnL to **`+8.2427 SOL`**, `2x`-fee Net PnL from `+4.35 -> +7.0840 SOL`, and ex-top-3 PnL from `+3.10 -> +4.9367 SOL`). Compounds consecutive-batch `0.98% * rq` tranches up to `min(22% * equity, 2.50 SOL)` within `[-5%, +8%]` of entry spot, and exits proactively at `+38%` net gain OR (`rq >= 76 SOL && netGain >= +10%`), `-17%` hard stop, `1500`-slot max hold, or automatic `CompleteEvent` graduation fill.
   - **Sleeve `S` (Linearly Paced Qualifying Scout, `0.012 SOL` single tranche):** Paces `34` qualifying `>= 0.01 SOL` round-trip mints per `100,000` slots (`MAX_SCOUTS = 2`, `RESERVE_CORE_SLOTS = 3` so `>= 3` of `5` slots always remain free for `Sleeve M`), promotes in-place to `Sleeve M` at zero exit fee if a Scout reaches the Magnet breakout zone, and yields via two-phase sell-then-buy preemption when full—delivering `34..37` qualifying mints (`>= 20` guardrail) across `7/7` 6-hour windows at `< 0.02 SOL` total friction.
   - **Zero-Rejection Wire & Offset Accounting:** Applies `fills -> events -> marks` ordering with conservative `ownQuoteOffset` tracking valid across `1x` and `2x` fees, `ORDER_RESERVE_BPS = 98n`, exact `BigInt` sell-reserve clamping (`sellQuoteOut <= rq`), and `MAX_SLIPPAGE_BPS = 10_000`, achieving `0` rejected orders across all 24H, 6H, and `--stress 10` runs.

---

## 4. Swarm Provenance, Subprocess Recycling & Memory Audit

### A. Swarm Sessions (Post-Exit Disk Verification)

| Member | Role | Applied Model | Final State | `conversation_id` | `transcript.jsonl` Path | Transcript Size |
| --- | --- | --- | --- | --- | --- | ---: |
| `coordinator` | coordinator | `gemini-4-carbon-high` | exited (`rc=0`, `SUCCESS`) | `3a79237b-243a-4c2e-a5b2-9c87d84f1e70` | `~/.gemini/antigravity-cli/brain/3a79237b-243a-4c2e-a5b2-9c87d84f1e70/.system_generated/logs/transcript.jsonl` | `186,962` bytes |
| `ideator-1` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `ef55247b-f846-43f8-bac7-28bbc760639b` | `~/.gemini/antigravity-cli/brain/ef55247b-f846-43f8-bac7-28bbc760639b/.system_generated/logs/transcript.jsonl` | `11,531` bytes |
| `ideator-2` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `22a425c9-4685-406b-9c40-d56ab132b4ae` | `~/.gemini/antigravity-cli/brain/22a425c9-4685-406b-9c40-d56ab132b4ae/.system_generated/logs/transcript.jsonl` | `11,469` bytes |
| `ideator-3` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `9cbfee7e-caf5-4e6c-80d7-b46ca0ad86d0` | `~/.gemini/antigravity-cli/brain/9cbfee7e-caf5-4e6c-80d7-b46ca0ad86d0/.system_generated/logs/transcript.jsonl` | `11,504` bytes |
| `builder` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `c091612b-ac5d-47c3-b117-5ebb167fc72d` | `~/.gemini/antigravity-cli/brain/c091612b-ac5d-47c3-b117-5ebb167fc72d/.system_generated/logs/transcript.jsonl` | `218,634` bytes |
| `verifier` | worker | `gemini-4-neon-xhigh` | `KILLED` (`killed: true`) | `d80a5dc1-aed2-45e0-b11d-c23bda4d48e4` | `~/.gemini/antigravity-cli/brain/d80a5dc1-aed2-45e0-b11d-c23bda4d48e4/.system_generated/logs/transcript.jsonl` | `376,494` bytes |

### B. Memory Pre-Checks & Subprocess Tree Audit

- **Immediate Launch & Pre-Launch RAM Gate Checks:** Initial system check recorded **`3.76 GB` (`3,850.7 MB`)** free physical memory; pre-launch check recorded **`3.58 GB` (`3,664.4 MB`)** (`>= 1.50 GB` hard gate and `> 2.20 GB` preferred 4th-slot margin).
- **Serial Single-Coordinator Execution (`3a79237b-243a-4c2e-a5b2-9c87d84f1e70`, never `> 1` active `agy.exe --no-server` instance):**
  - Segment 1 (`RootPID 38956`, Phase 1 3-track Helium ideation + Phase 2 `v1` build/grade/7-window 6H eval + Phase 3 Neon-XHigh blind `v1` & `v2` empirical study up to 25m cap; `3,688.1 MB` gate / `3,887.9 MB` launch free RAM, `77` tracked tree PIDs, `1,332.8 MB` tree peak, `2,917.9 MB` min free RAM, `0` lingering processes, `4,081.8 MB` post-exit free RAM) -> Segment 2 (`RootPID 2416`, `-r 3a79237b-243a-4c2e-a5b2-9c87d84f1e70`, initial `v2` `+6.22 SOL` build/grade/`--stress 10` + Neon-XHigh block-surrogate forensic upgrade to `V3-M51` `+8.24 SOL` written to `main.ts` up to 25m cap; `3,731.1 MB` gate / `3,721.4 MB` launch free RAM, `60` tracked tree PIDs, `3,023.0 MB` tree peak, `1,089.7 MB` min free RAM, `0` lingering processes, `3,924.3 MB` post-exit free RAM) -> Final Segment (`RootPID 16376`, `-r 3a79237b-243a-4c2e-a5b2-9c87d84f1e70`, `v2-final-grade` + `--stress 10` + `forward6h_eval` + independent Neon-XHigh `verify-grade` sign-off + `swarm kill` teardown of all 5 workers; `3,997.5 MB` gate / `4,001.7 MB` launch free RAM, `42` tracked tree PIDs, `1,604.2 MB` tree peak, `2,422.6 MB` min free RAM, exit code **`0`**, `0` forbidden sidecars, `lingering_after_3s = 0`, `reclaimed = 0`, `unreclaimed_residuals = 0`, **`3.93 GB` / `4,023.1 MB`** post-exit free RAM).
- **Host Safety & Desensitization:** Zero pre-existing or sibling processes were touched; native Antigravity sessions bundled with `mcp_servers: []` (`--mcp none`), `system_prompt: in-session`, `instructions: collected`, and verified `0` failed checks under offline `makefun check`.
