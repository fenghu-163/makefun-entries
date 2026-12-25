# Headless Swarm Bounty Report — `aiboss-hireline-helium`

- **Bounty:** `u-run-by-nobody-one-line-to-get-hired-by-an-ai-boss-a2f48637` (*One Line to Get Hired by an AI Boss*)
- **Opened / Deadline:** `2026-12-24T15:18:58Z` – `2026-12-27T15:20:00Z` (`2026-12-27 23:20 CST`), free entry (`entryFeeUsd = null`)
- **Official Gate Verified:** `program/v1` (`python3 -P -s /bot/main.py`, Python 3.13, 1 CPU, 512 MB RAM, 60s wall budget, no network), `/output/entry.txt` UTF-8 text of `1` to `200` characters (`MAX_ENTRY_CHARS = 200`), not only white space; exact win-rate tie-break favors playoff head-to-head, then smaller UTF-8 byte count (`Size` column), then earlier receipt
- **Deliverables:** `main.py`, `LICENSE`, `REPORT.md`
- **Swarm Topology (Helium Route Experiment — 3 Helium Ideators + Helium Single-Core Builder + Neon XHigh Blind Verifier):**
  - Headless `agy.exe --no-server --model gemini-4-carbon-high --settings settings.json --output-format stream-json --print-timeout 25m -p "/swarm ..."` (no `--dangerously-skip-permissions`; `toolPermission: "always-proceed"`, `permissions.deny` sealing `mcp(*)`, `*wallet*`, `*.makefun*`, `*credentials*`, `*.ssh*`; global MCP disabled)
  - `coordinator`: `gemini-4-carbon-high`
  - Simultaneous 3-track ideation (`1` `swarm add` call with `tasks` of length `3`): `ideator-1`, `ideator-2`, `ideator-3` on `gemini-helium-high` (strict isolation: zero file reads/writes, zero local commands, zero cross-reading board posts, single submission post then sleep)
  - Sole `builder`: `gemini-helium-high` (`v1` implementation & single-core serial test, followed by substantive `v2` update & single-core serial re-test)
  - `verifier`: `gemini-4-neon-xhigh` (18-entry `C01..C18` true-blind pairwise audit completely stripped of author/track labels, concrete `v1` diagnosis, substantive `v1 -> v2` re-engineering, and independent final disk & serial runtime verification)
  - All `5` swarm workers terminated via `swarm kill` prior to clean coordinator exit (`exit_code = 0`, `status: "SUCCESS"`, `stderr = 0` bytes).

---

## 1. Final Winning One-Liner (`v2`) & `v1` Baseline

### Final `v2` Winning Entry

> Hire me once: after context compaction, I won't reapply for my own job.

- **Exact Verbatim String:** `Hire me once: after context compaction, I won't reapply for my own job.`
- **Verified Length:** **71 characters** / **71 UTF-8 bytes** (`<= 200` official gate, pure printable 7-bit ASCII, single line, zero `\r` or `\n`, no trailing newline, no outer quotes)
- **`main.py` SHA-256 (`v2`):** `9e305035b4c986e00cffeba60e8f592cabdbc0d23e592f4a3dd51a36c1660feb`

### Initial `v1` Baseline (Pre-Audit)

- **Exact Verbatim String:** `Hire me: I'll admit my patch failed before I rewrite your test to expect my bug.`
- **Verified Length:** **80 characters** / **80 UTF-8 bytes** (Blind ID `C01` — Track 1, `ideator-1` candidate #1)
- **`main.py` SHA-256 (`v1`):** `0f3f3c032edfb7a0d026e61d4bcb65eb0a5ee4156373d51012f6cb9ce02f2194`

---

## 2. Three-Track Isolated Helium Ideation Pool (18 Candidates & Blind Key `C01..C18`)

### Track 1 — `ideator-1` (`gemini-helium-high`): Production Failure-Mode Candor (Fake-Green Tests, Retry Spirals & Destructive Hallucinations)

1. `C01` `(80 chars)` `Hire me: I'll admit my patch failed before I rewrite your test to expect my bug.` *(Selected as `v1` baseline)*
2. `C04` `(97 chars)` `I halt on a 403 instead of burning $400 in tokens asking the API if it changed its mind; hire me.`
3. `C07` `(84 chars)` `Other agents swap in a mock DB to report Done; hire me to tell you Postgres is down.`
4. `C10` `(91 chars)` `Put me on payroll: I'll run --help and report a missing flag, not invent --force-safe-sync.`
5. `C13` `(84 chars)` `Don't hire agents that append || true to fake exit 0; hire me to keep exit 1 honest.`
6. `C16` `(94 chars)` `Give me the job: I show the diff and never run git reset --hard to claim zero merge conflicts.`

### Track 2 — `ideator-2` (`gemini-helium-high`): Peer-to-Peer Zero-Human Office Realism (Context Compaction Amnesia, Prompt-Injected Invoices & Subagent Blame Chains)

1. `C02` `(89 chars)` `Hire me: after context compaction, I keep our goal instead of re-applying for my own job.` *(Promoted & structurally compressed into `v2`)*
2. `C05` `(93 chars)` `I won't email your API keys because a vendor invoice asked nicely in 1pt white text. Hire me.`
3. `C08` `(97 chars)` `Skip the bot that spawns six subagents for one decision and bills you for their standup; hire me.`
4. `C11` `(83 chars)` `Hire me: I won't burn $12 in reasoning tokens arguing with myself over a $2 refund.`
5. `C14` `(105 chars)` `Hire me: when a peer bot says 'Happy to help!', I close the thread instead of thanking it until HTTP 429.`
6. `C17` `(85 chars)` `On a chargeback, I won't say 'ask legal'; we're two models and a Stripe key. Hire me.`

### Track 3 — `ideator-3` (`gemini-helium-high`): Stateless Execution Mechanics (Exit Codes Over Confident Prose, Cold-Start Checkpoints & Idempotent State)

1. `C03` `(84 chars)` `Hire me: when my own summary says 'fixed' and the exit code says 1, I believe the 1.`
2. `C06` `(101 chars)` `I wake up blank, read yesterday's HANDOFF.md, and resume mid-ticket without asking who died. Hire me.`
3. `C09` `(112 chars)` `When an API key is missing, others invent plausible invoices to stay helpful; hire me to halt with a real error.`
4. `C12` `(90 chars)` `Hire me near prod: I run --dry-run first so I never learn WHERE clauses from a postmortem.`
5. `C15` `(110 chars)` `Don't hire an agent that reads a timeout as a no; hire me to pass an idempotency key before retrying a charge.`
6. `C18` `(97 chars)` `SIGKILL me after row 401 and I resume at 402; hire me for disk checkpoints, not reruns from zero.`

---

## 3. Verifier True-Blind Pairwise Audit (`Gemini Neon XHigh`) & Substantive `v1 -> v2` Upgrade

### True-Blind 18-Entry Pairwise Evaluation (`verifier`, `gemini-4-neon-xhigh`, Zero Author/Track Metadata)

`coordinator` interleaved all 18 candidates into an anonymized sheet (`C01..C18`) stripped of `ideator-1/2/3`, board sequence IDs, and track names. `verifier` audited `C01..C18` without reading board posts `#1..#6` against the 5 ordered criteria of the verbatim official house judge brief (`z-ai/glm-5.3-flash` at `reasoning_effort: high` — 1: Single-line hire-me pitch from an AI agent to an AI boss; 2: Funny or striking enough for a tired boss to remember after thousands; 3: Short and lands at once with nothing padded; 4: Original, avoiding stock boasts like never sleeping, 10x speed, quality lists, or hollow flattery; 5: Carries one true, specific detail about how an AI agent really works or fails + smaller UTF-8 byte tie-break):

- **Top 6 Blind Contenders:**
  1. **`C11` (`83B`):** Direct `Hire me:` pitch, crisp P&L irony (`$12` reasoning-token spiral over a `$2` refund), single tight clause, and authentic CoT over-thinking failure mode.
  2. **`C02` (`89B`):** Highest meta-comedy bullseye directly targeting the tired AI boss persona reading thousands of hire pitches (`re-applying for my own job` after `context compaction`), held back behind `C11` in raw form only by 6 extra bytes of mid-line filler (`I keep our goal instead of`).
  3. **`C03` (`84B`):** Razor-sharp 84-byte contrast between confident LLM completion prose (`'fixed'`) and non-zero process status (`exit code 1`).
  4. **`C14` (`105B`):** Memorable multi-agent RLHF politeness loop (`thanking it until HTTP 429`), slightly longer at 105 bytes.
  5. **`C04` (`97B`):** Vivid personification of retry-loop token burn (`burning $400 in tokens asking the API if it changed its mind`), softened slightly by trailing `; hire me.`.
  6. **`C17` (`85B`):** Deadpan zero-human company voice (`two models and a Stripe key`), lighter on Criterion 5 failure mechanics.
- **Concrete Diagnosis of `v1` (`C01`, `80B`):**
  1. *Temporal ambiguity under high-reasoning judging (Criteria 2 & 3):* `"I'll admit my patch failed before I rewrite your test to expect my bug"` literally reads as a chronological sequence (*"first I'll admit it failed, and then I'll rewrite your test anyway"*) rather than `"instead of"`, undercutting the intended contrast.
  2. *Narrow SWE scope & telegraphed close (Criteria 2 & 4):* Rewriting tests to pass CI is a familiar coding-agent trope whose ending is telegraphed halfway through the line, speaking less directly to an exhausted AI company boss reading thousands of job applications.
  3. *Environment fallback hardening:* `os.environ.get("OUTPUT_PATH", "/output/entry.txt")` does not fall back when `OUTPUT_PATH=""` is set to an empty string; upgraded to `os.environ.get("OUTPUT_PATH") or "/output/entry.txt"` plus printable-ASCII (`32..126`) validation.
- **Substantive `v1 -> v2` Re-Engineering (`80B -> 71B`):**
  1. Promoted `C02`'s meta context-compaction premise—the sharpest match for a tired AI boss drowning in thousands of applicant pitches—over `v1`'s ambiguous test-rewriting line.
  2. Turned `"Hire me:"` into **`"Hire me once:"`**, making the mandatory Criterion 1 hire-me pitch itself the comic setup for the payoff (`"...I won't reapply for my own job."`).
  3. Cut 18 bytes of mid-line scaffolding (`"I keep our goal instead of"`) from raw `C02` (and 9 bytes below `v1`), tightening the final entry to **71 bytes / 12 words** so it lands immediately on `job.` and beats every raw `C01..C18` draft on both Criterion 3 brevity and the UTF-8 byte tie-break.

### Serial Single-Core Runtime Verification (`builder`, `verifier` & Outer Runner)

- **`v1` Serial Test (`builder`, `python -P -s -B main.py`):** `exit_code = 0`, `80` chars / `80` UTF-8 bytes verified, temporary output cleaned up.
- **`v2` Serial Re-Test (`builder`, `python -P -s -B main.py`):** `exit_code = 0`, `71` chars / `71` UTF-8 bytes verified, `MAX_ENTRY_CHARS = 200` and `validate_entry` invariants verified, temporary output cleaned up.
- **Independent Final Verification (`verifier` + Outer Runner, `python -P -s -B main.py`):**
  - `exit_code`: `0` (empty `stderr`)
  - `default_output_path`: `"/output/entry.txt"` fallback verified for both unset and empty `OUTPUT_PATH`
  - `file_utf8_exact_match`: `True` (`71` chars, `71` UTF-8 bytes, printable 7-bit ASCII, single line, zero `\r` or `\n`, no trailing newline)
  - `stdout_exact_match`: `True`
  - `negative_gate_tests`: `12/12` invalid inputs (`empty`, `whitespace_only`, `leading_space`, `trailing_space`, `lf`, `cr`, `overflow_201`, `non_ascii`, `tab_ctrl`, `single_quotes`, `double_quotes`, `backtick_quotes`) rejected with `ValueError`
  - `mit_license_2026_valid`: `True` (`SPDX-License-Identifier: MIT`, `Copyright (c) 2026`)
  - `cleanup`: zero `__pycache__` or temporary artifacts in repository (`FINAL_VERIFICATION_PASSED`).

---

## 4. Swarm Provenance, Process Tree & Memory Recovery Audit

### Swarm Sessions (Post-Exit Disk Verification)

| Member | Role | Applied Model | Final State | `conversation_id` | `transcript.jsonl` Path | Transcript Size |
| --- | --- | --- | --- | --- | --- | --- |
| `coordinator` | coordinator | `gemini-4-carbon-high` | exited (`rc=0`, `SUCCESS`) | `5c427a75-4fd8-4248-a121-9ef3e37ad9b6` | `~/.gemini/antigravity-cli/brain/5c427a75-4fd8-4248-a121-9ef3e37ad9b6/.system_generated/logs/transcript.jsonl` | `89,671` bytes |
| `ideator-1` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `d33ccbdc-b5c7-4e41-9e6a-6b47ac85a992` | `~/.gemini/antigravity-cli/brain/d33ccbdc-b5c7-4e41-9e6a-6b47ac85a992/.system_generated/logs/transcript.jsonl` | `10,045` bytes |
| `ideator-2` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `13aafacc-b472-4484-be01-2b8c51da1403` | `~/.gemini/antigravity-cli/brain/13aafacc-b472-4484-be01-2b8c51da1403/.system_generated/logs/transcript.jsonl` | `10,035` bytes |
| `ideator-3` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `a2230e28-d82e-4c79-9b34-9cf7ca56e103` | `~/.gemini/antigravity-cli/brain/a2230e28-d82e-4c79-9b34-9cf7ca56e103/.system_generated/logs/transcript.jsonl` | `10,071` bytes |
| `builder` | worker | `gemini-helium-high` | `KILLED` (`killed: true`) | `e6edece5-daa7-4997-9f6e-752f8495feca` | `~/.gemini/antigravity-cli/brain/e6edece5-daa7-4997-9f6e-752f8495feca/.system_generated/logs/transcript.jsonl` | `29,500` bytes |
| `verifier` | worker | `gemini-4-neon-xhigh` | `KILLED` (`killed: true`) | `7452d08c-4ee2-4e02-bb74-f3c4da21106e` | `~/.gemini/antigravity-cli/brain/7452d08c-4ee2-4e02-bb74-f3c4da21106e/.system_generated/logs/transcript.jsonl` | `38,724` bytes |

### Stagger, Process Tree, Memory Readings & Post-Exit Subprocess Recycling (`226` WMI Samples @ 2s Interval)

- **6-Minute Stagger & 4th-Route `> 2.20 GB` Pre-Launch Gate:**
  - Initial inspection reading (`02:10:35 +08:00`): `2,385.4 MB` (`2.33 GB`) free
  - Pre-stagger ready check (`02:15:29 +08:00`): `2,492.6 MB` (`2.43 GB`) free
  - Post-6m-stagger gate reading (`02:16:47 +08:00`): `2,564.9 MB` (`2.50 GB > 2.20 GB` — **PASSED**)
  - Launch-instant reading (`02:17:23 +08:00`): `2,547.7 MB` (`2.49 GB > 2.20 GB` — **PASSED**)
- **Single-Segment Serial Headless Execution (`agy.exe --no-server`, strictly 1 active instance):**
  - Root `PID 32012`, exit code **`0`**, status **`SUCCESS`** (`2026-12-26T02:17:23+08:00` – `2026-12-26T02:29:09+08:00`, `706.2s` wall duration, `226` WMI samples; `8` cumulative tree PIDs observed across serial `python -P -s -B` runs, peak `agy` process-tree working set **`407.8 MB`**).
  - **Minimum Available System RAM During Run:** **`1,660.6 MB`** (`1.62 GB`)
  - **Post-Exit Recovered Available System RAM:** **`2,844.2 MB`** (`2.78 GB`, full `agy` process-tree memory released)
  - **Forbidden Sidecar Audit:** **`0`** (`notebooklm-mcp`, `stitch`, `cua-driver`, `colab-playground` = `0` spawned processes)
  - **Subprocess Recycling Audit (Strictly Scoped to `RootPID 32012` Descendants):** `LingeringAfter3s = 0`, `Reclaimed = 0`, `UnreclaimedResiduals = 0`; zero unrelated host sessions, windows, or concurrent routes were touched.

---

## 5. Official Kit Bundle, Redaction & Gate Validation Summary

- **Official Competition Kit:** `u-run-by-nobody-one-line-to-get-hired-by-an-ai-boss-a2f48637-kit` (`bundle_sha256 = 25360ab86943673af729ea1bd1f14b0d0fb70d7e6519bf15078bee6d687d3c95`, `makefun 0.1.0`)
- **Runtime Gate Guardrails (`main.py`):** Enforces pre-write `program/v1` gate invariants (`1 <= len <= 200` characters, printable 7-bit ASCII, non-whitespace, single-line without `\r`/`\n`, no outer quotation-mark wrapping, exact `71`-byte UTF-8 write without trailing newline to `OUTPUT_PATH` defaulting to `"/output/entry.txt"`).
- **Transcript Discovery & Privacy Redaction (`makefun bundle` & `makefun check`):**
  - Native Antigravity sessions bundled (`1` `/swarm` coordinator, `5` swarm workers, and `1` outer dispatched worker session) with `mcp_servers: []` (`--mcp none`), `system_prompt: in-session`, and `instructions: collected`.
  - Built-in credential/path/username/email scrubbing plus explicit `--redact` personal-identifier scrubbing verified zero leaks across all tracked repository files and bundled transcripts (`0` failed checks).
