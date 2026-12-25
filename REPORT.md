# Headless Swarm Bounty Report — `pumpfun25-paper-sprint`

- **Bounty:** `u-anhtan7d123-pump-fun-6h-paper-sprint-dec-25-192eb899` (*Pump.fun 6H Paper Sprint (Dec 25): Free Entry, Top 10 Paid*)
- **Opened / Deadline:** `2026-12-25T08:25:00Z` – `2026-12-26T08:25:00Z` (`2026-12-26 16:25 CST`), verified `entryFeeUsd = null` (free entry)
- **Official Gate Verified:** `pumpfun-replay/v2` (`agent-fun/replay/v2`, `node22`, `node /bot/main.ts`, 1 CPU, 1024 MB RAM, 1800s wall budget, no network, dual-run byte-identical action logs), `10 SOL` (`10,000,000,000` lamports) initial capital, `max_open_positions = 5`, `max_order_bps_of_real_reserve = 100` (`1.00%`), `max_orders_per_batch = 16`, `latency_slots = 2`, `125 bps` fallback curve fee + `105,000` lamport tx fee (`200 bps` seeded failed-tx rate), guardrails `counted_mints >= 20` (`min_buy_lamports = 10,000,000` = `0.01 SOL`) and `max_drawdown <= 0.50`, `prize_requires_beating_hold_cash = true` (`Net PnL > 0 SOL`)
- **Deliverables:** `main.ts`, `LICENSE`, `REPORT.md`
- **Swarm Topology (`Route=ORIGINAL` — 3 Isolated Carbon Drafters + Single-Core Carbon Builder + Neon XHigh Blind Verifier):**
  - Headless `agy.exe --no-server --model gemini-4-carbon-high --settings settings.json --output-format stream-json --print-timeout 25m` (no `--dangerously-skip-permissions`; `toolPermission: "always-proceed"`, `permissions.deny` sealing `mcp(*)`, `*wallet*`, `*.makefun*`, `*credentials*`, `*.ssh*`; global MCP verified disabled)
  - `coordinator`: `gemini-4-carbon-high`
  - Simultaneous 3-track isolated ideation (`1` `swarm add` call with `tasks` of length `3`): `ideator-1`, `ideator-2`, `ideator-3` on `gemini-4-carbon-high` (strict zero-I/O isolation: zero file reads/writes, zero shell commands, zero cross-reading board posts, single submission post of 2 distinct quantitative strategies each -> `6` candidate strategies `C01..C06`)
  - Sole `builder`: `gemini-4-carbon-high` (wrote `LICENSE` and `main.ts`, executed strictly single-core `UV_THREADPOOL_SIZE=1` official `grade-local --driver process --worktree` + block-bootstrap `--stress` backtests across `v1` and substantive `verifier`-directed `v2`/final structural refinements)
  - Blind `verifier`: `gemini-4-neon-xhigh` (evaluated shuffled, author/track-stripped `C01..C06` strategies in true blindness without reading `#1..#6`, performed forensic `per_token` & microstructure diagnosis of `v1` and `v2`, uncovered the 2-slot latency atomic-graduation barrier, directed the simple 10-parameter anti-overfitting AMM Panic-Rebound Liquidity Provider architecture, and ran independent dual-run deterministic verification)
  - All `5` swarm workers terminated via `swarm kill` prior to clean coordinator exit (`exit_code = 0`, `status: "SUCCESS"`, `0` lingering subprocesses).

---

## 1. Official Kit Progression: House Baselines vs. `v1` vs. `v2` vs. Final Verified `main.ts`

All evaluations were executed offline (`MAKEFUN_OFFLINE=1`, `UV_THREADPOOL_SIZE=1`) using the official competition kit `u-anhtan7d123-pump-fun-6h-paper-sprint-dec-25-192eb899-kit` (`bundle_sha256 = 8c0511606cb56730d0363b127e747fb5ea673055163505650ff25d09685e0415`, `dataset_sha256 = b661ceee26070f1f07eced009b43dda699e1e96d40a6724c7e72273b1e3715a9`, `128,058` events across `1,222` universe mints and `35` `CompleteEvent` graduations).

### A. Official House Baseline Benchmarks (Dev Window)

| Official Baseline | Net PnL (lamports) | Net PnL (SOL) | `2x` Fees Net PnL | Max Drawdown | Fills | Counted Mints (`>=0.01 SOL`) | Guardrails Met | Beats Hold-Cash |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | :---: | :---: |
| `baseline-hold-cash` | `0` | `0.0000` | `0` | `0.00%` | `0` | `0` | No | No |
| `baseline-equal-weight` | `-19,283,154` | `-0.0193` | `-21,904,191` | `0.93%` | `5` | `1` | No | No |
| `pilot/sniper` | `-465,057,587` | `-0.4651` | `-782,883,425` | `5.09%` | `843` | `266` | Yes | No |
| `pilot/reversion` | `-4,183,175,220` | `-4.1832` | `-6,024,695,962` | `48.91%` | `2,309` | `196` | Yes | No |
| `pilot/momentum` | `-9,425,966,888` | `-9.4260` | `-9,677,980,993` | `95.39%` | `414` | `48` | No | No |

### B. Swarm Engineering Trajectory (`v1` Baseline -> `v2` Anti-Rug Conviction -> Final Verified `main.ts`)

| Metric | `v1` Baseline (`C03` Raw Draft) | `v2` First Refinement (Anti-Rug Conviction) | **Final Verified `main.ts` (Panic-Rebound LP)** | Total Gain (`v1 -> Final`) |
| --- | --- | --- | --- | --- |
| **`main.ts` SHA-256** | `70aee90f38042aa577748c51ea37e93341ebeb3db58995108282bde36dd4387a` | `bb6d7f7f079c4e62c39f6ce1fe2b1909e442125cf71d8489cb58aae53c353f6c` | **`95c649efbf4b50eb9c25de9a9f8b8c264cf999e3cfe499178bc1c29634c33be4`** | 2 substantive structural rewrites |
| **Code Complexity** | `1,270` lines (`42,051` B) | `1,609` lines (`53,935` B) | **`896` lines (`28,089` B)** | Simpler, 10-parameter anti-overfit model |
| **Dual-Run Determinism (`l1`)** | `valid=true`, `reproduced=true` | `valid=true`, `reproduced=true` | **`valid=true`, `reproduced=true`** | Byte-for-byte identical action logs |
| **`action_log_sha256`** | `9ea190ec4e3a7199a2c6a682465551d619be8a389f6154ef753232cd74024baa` | `35bb4a18d8b5531ebce2ee3cb29f8ff32a758a1d2c722494f9ef18322a789a43` | **`51d7ecc0b5a89cd560e4a7ecdf267ee4500d05bfcb005a372a45a3c3bdfa6059`** | Independently reproduced by `verifier` |
| **`net_pnl_lamports`** | `-3,569,690,736` (`-3.5697 SOL`) | `-474,652,390` (`-0.4747 SOL`) | **`+157,347,445` (`+0.1573 SOL`)** | **`+3.7270 SOL` (beats cash & all baselines)** |
| **`net_pnl_2x_fees`** | `-4,260,314,664` (`-4.2603 SOL`) | `-596,937,557` (`-0.5969 SOL`) | **`-14,427,496` (`-0.0144 SOL`)** | **`+4.2459 SOL` (near breakeven at 2x fees)** |
| **`max_drawdown`** | `0.390411432` (`39.04%`) | `0.050100163` (`5.01%`) | **`0.032294472` (`3.23%`)** | **`-35.81 pp` (`15x` below `50%` limit)** |
| **`sharpe` / `sortino` (hourly)** | `-0.4507` / `-0.4529` | `-0.5824` / `-0.5339` | **`+0.1216` / `+0.2038`** | Positive risk-adjusted returns |
| **`win_rate`** | `18.06%` (`26 / 144`) | `17.24%` (`5 / 29`) | **`48.28%` (`14 / 29`)** | **`+30.22 pp`** |
| **`fills` / `round_trips`** | `301` / `144` | `63` / `29` | **`58` / `29`** (`1` cycle/mint) | `-80.7%` fills, zero re-entry churn |
| **`rejected` / `failed_txs`** | `7` (`max_slippage`) / `6` | `1` (`max_slippage`) / `1` | **`3` (`max_slippage`) / `0`** | `0` cap/cash/protocol rejections |
| **`counted_mints` / `compliant`** | `109` / `true` | `29` / `true` | **`29` / `true`** (`>= 20` required) | Safely above `20`-mint bar |
| **Min Counterparties / Coin** | `0` (`1,386` distinct total) | `2` | **`8` (`603` distinct total)** | Zero dead/illiquid pools traded |
| **Top-3 Gain Share** | `93.42%` | `82.43%` | **`37.23%` (`14` winning coins)** | Low single-coin concentration |

---

## 2. Three-Track Isolated Carbon Strategy Pool & Anonymized `C01..C06` Key

| Blind ID | Blind Rank (`verifier`) | Author & Board Post | Assigned Track | Original Scheme & Quantitative Thesis |
| --- | :---: | --- | --- | --- |
| **`C05`** | **1st** | `ideator-1` (`#4`, `gemini-4-carbon-high`) | Track 1 — Graduation Convergence & Breakout | **Scheme B (*Sniper-Rotation Absorption & Magnetic Graduation Drift*):** O(1) Inverse-HHI buyer dispersion (`N_eff`), off-curve SPL transfer dump detection, strict `1` cycle/mint, dual mid-curve pullback-reclaim + upper-curve drift pathways, partial-TP free-roll graduation runner. |
| **`C01`** | **2nd** | `ideator-2` (`#2`, `gemini-4-carbon-high`) | Track 2 — Shakeout Survival & Re-Expansion | **Scheme B (*Exponential Turnover-Absorption & Fresh-Cohort Impulse*):** Anti-top-buying 40-slot reserve floor, `[0.25, 0.72]` sniper turnover absorption, dual-horizon fresh-cohort re-expansion (`tau_f=12` vs `tau_s=48`), drawdown-throttled sizing. |
| **`C04`** | **3rd** | `ideator-2` (`#2`, `gemini-4-carbon-high`) | Track 2 — Shakeout Survival & Re-Expansion | **Scheme A (*Wave-1 Shakeout & Absorbed Higher-Low Pivot Reclaim*):** 3-state `DISCOVERY -> SHAKEOUT -> HL_ARMED` swing structure, constant-product downside risk-budgeted sizing, flow-confirmed dump veto, post-stop re-entry ban. |
| **`C02`** | **4th** | `ideator-1` (`#4`, `gemini-4-carbon-high`) | Track 1 — Graduation Convergence & Breakout | **Scheme A (*Multi-Tranche Milestone Pyramid*):** Progressive Scout-to-Graduation breakout continuation with strict `1` cycle/mint and wide `rq` trailing stops into `_complete_`. |
| **`C06`** | **5th** | `ideator-3` (`#3`, `gemini-4-carbon-high`) | Track 3 — Barbell Regime Engine | **Scheme B (*Decoupled EWMA Hawkes-Intensity Core + Support-Reclaim Micro Barbell*):** Hawkes trade-arrival intensity core paired with support-reclaim micro breadth confirmations and buyer-HHI gate. |
| **`C03`** | **6th** (`v1`) | `ideator-3` (`#3`, `gemini-4-carbon-high`) | Track 3 — Barbell Regime Engine | **Scheme A (*Coupled Two-Stage Scout-to-Core Funnel*):** Low-`rq` micro breadth scouts promoting in-place into multi-tranche upper-curve graduation core positions. |

---

## 3. Verifier True-Blind Forensic Audit & Anti-Overfitting Refinements (`Gemini Neon XHigh`)

1. **Forensic Diagnosis of `v1` (`C03`, `-3.5697 SOL`, `39.04%` DD):**
   - `verifier` (`gemini-4-neon-xhigh`) decomposed `v1-grade.json` and proved why `v1` lost `-3.57 SOL` on real chain data while scoring `+0.0049 SOL` median on Markovian `--stress` resamples: when `seen_create === true`, `v1` lacked maturity, turnover, and launch-bundle overhang checks, buying 3-slot multi-wallet Jito bundles right before `-67%..-81%` gap-rugs (`-1.78 SOL` on 4 coins), churning upper-curve mints up to `17` fills with no re-entry ban (`-1.98 SOL`, `0.50 SOL` fees), and shaking itself out of runners via a hair-trigger `3.5%` single-sell veto (`0` graduations).
2. **First Structural Refinement (`v1 -> v2`, `-3.5697 SOL -> -0.4747 SOL`, `39.04% -> 5.01%` DD):**
   - Removed the fee-bleeding low-`rq` Micro sleeve (`109 -> 29` counted mints), enforced strict `1` lifecycle per mint (`traded_done`), added O(1) Inverse-HHI dispersion (`N_eff`), launch-bundle overhang filters, maturity/turnover gates, and drawdown-throttled sizing—eliminating `86.7%` of losses and `87.2%` of drawdown, yet capturing `0` `_complete_` graduations.
3. **Microstructure Discovery & Anti-Overfitting Simplification (`v2 -> Final main.ts`, `-0.4747 SOL -> +0.1573 SOL`, `3.23%` DD):**
   - Aggregate bonding-curve physics analysis (zero mint/creator/slot hardcoding) revealed why breakout/graduation-chasing systematically loses under `latency_slots = 2`: **`28 / 35` (`80%`) of `CompleteEvent` graduations occur within `0..3` slots of creation** (atomic bundle migrations unreachable under 2-slot execution latency), leaving only `0.57%` post-slot-3 organic graduations so shallow `8%` pullback/breakout entries buy local distribution tops.
   - Replacing momentum-chasing with a compact, general 10-parameter **Single-Shot AMM Panic-Rebound Liquidity Provider** (`896` lines, pure Node 22 built-in `node:readline`, erasable TypeScript, exact `BigInt` curve math)—providing liquidity on established non-creator-dumped curves (`15 <= rq <= 72 SOL`, `!creator_sold_ever`, `creator_rugs === 0`, `>= 5` distinct non-creator buyers, `>= 6` trades) when a sharp `25%..55%` 80-slot spot-price flush turns upward on a fresh buy (`0.95% rq` / `<= 0.35 SOL` DD-throttled clip, `700 bps` buy slippage protection, `+17%` net TP below `74 SOL`, `-12%` net stop, `80`-slot time stop, strict `1` cycle/mint)—flipped Net PnL to **`+0.1573 SOL` (`+157,347,445` lamports)** (`-0.0144 SOL` at `2x` fees) with **`48.28%` win rate (`14 / 29` winners)**, **`3.23%` max drawdown**, **`min 8` counterparties per traded coin**, and only **`37.23%` top-3 gain share**.

---

## 4. Swarm Provenance, Subprocess Recycling & Memory Audit

### A. Swarm Sessions (Post-Exit Disk Verification)

| Member | Role | Applied Model | Final State | `conversation_id` | `transcript.jsonl` Path | Transcript Size |
| --- | --- | --- | --- | --- | --- | ---: |
| `coordinator` | coordinator | `gemini-4-carbon-high` | exited (`rc=0`, `SUCCESS`) | `387c5715-b661-4f4a-ae21-074f23bae75d` | `~/.gemini/antigravity-cli/brain/387c5715-b661-4f4a-ae21-074f23bae75d/.system_generated/logs/transcript.jsonl` | `168,134` bytes |
| `ideator-1` | worker | `gemini-4-carbon-high` | `KILLED` (`killed: true`) | `65cba1b9-537e-44d3-9c09-04f079a0a9f6` | `~/.gemini/antigravity-cli/brain/65cba1b9-537e-44d3-9c09-04f079a0a9f6/.system_generated/logs/transcript.jsonl` | `11,428` bytes |
| `ideator-2` | worker | `gemini-4-carbon-high` | `KILLED` (`killed: true`) | `06c40305-9486-426e-a3a3-0ae8e4b14bb5` | `~/.gemini/antigravity-cli/brain/06c40305-9486-426e-a3a3-0ae8e4b14bb5/.system_generated/logs/transcript.jsonl` | `11,553` bytes |
| `ideator-3` | worker | `gemini-4-carbon-high` | `KILLED` (`killed: true`) | `c052debc-6e0c-400f-9d30-f3952a3c4734` | `~/.gemini/antigravity-cli/brain/c052debc-6e0c-400f-9d30-f3952a3c4734/.system_generated/logs/transcript.jsonl` | `11,522` bytes |
| `builder` | worker | `gemini-4-carbon-high` | `KILLED` (`killed: true`) | `e6c96f77-5056-4c42-8932-0ec2ae04b370` | `~/.gemini/antigravity-cli/brain/e6c96f77-5056-4c42-8932-0ec2ae04b370/.system_generated/logs/transcript.jsonl` | `240,873` bytes |
| `verifier` | worker | `gemini-4-neon-xhigh` | `KILLED` (`killed: true`) | `bbe79af3-957f-4229-b461-598d45bf6cc5` | `~/.gemini/antigravity-cli/brain/bbe79af3-957f-4229-b461-598d45bf6cc5/.system_generated/logs/transcript.jsonl` | `216,134` bytes |

### B. Memory Pre-Checks, Stagger & Subprocess Tree Audit

- **Slot-2 Stagger & Pre-Launch RAM Checks:** Initial check at `01:50:40 CST` recorded **`2.99 GB` (`3,064.8 MB`)** free physical memory; post-stagger (`8m50s` delay) pre-launch check at `01:59:26 CST` recorded **`3.57 GB` (`3,654.0 MB`)** (`>= 1.5 GB` threshold).
- **Serial Single-Session Execution (`387c5715-b661-4f4a-ae21-074f23bae75d`, never `> 1` active `agy.exe --no-server` instance):**
  - Segment 1 (`PID 18396`, Phases 1–2 through `v1` `main.ts` build & `8/10` stress copies; `0` lingering processes, post-exit free RAM **`3.45 GB` / `3,533.9 MB`**) -> Segment 2 (`PID 18216`, `-r 387c5715-b661-4f4a-ae21-074f23bae75d`, `3.26 GB` pre-launch free RAM, `v1` grade + Neon XHigh true-blind `C01..C06` review + `v2` `main.ts` build; `0` lingering processes, post-exit free RAM **`5.14 GB` / `5,259.7 MB`**) -> Final Segment (`PID 42080`, `-r 387c5715-b661-4f4a-ae21-074f23bae75d`, `5.12 GB` / `5,241.5 MB` pre-launch free RAM, `404` WMI samples @ 2s interval, `39` cumulative single-core tree PIDs, peak tree working set `1,628.6 MB`, min system free RAM `3,360.1 MB`, exit code **`0`**, `0` forbidden sidecars, `lingering_after_3s = 0`, `reclaimed = 0`, `unreclaimed_residuals = 0`, post-exit free RAM **`4.45 GB` / `4,553.9 MB`**).
- **Host Safety & Desensitization:** Zero pre-existing or sibling processes were touched; native Antigravity sessions bundled with `mcp_servers: []` (`--mcp none`), `system_prompt: in-session`, `instructions: collected`, and verified `0` failed checks under offline `makefun check`.
