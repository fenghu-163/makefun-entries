# Quarter Day

Hourly Solana Trading Bot Sprint (Dec 26) · `u-anhtan7d123-hourly-solana-trading-bb48c7e2`

## Handoff

The competition API returned `entryFeeUsd=null`, `status=open`, `acceptingSubmissions=true` and `race=null` at the opening check. The contest opened at 2026-12-26 08:02 UTC and closes at 2026-12-28 00:00 UTC. The official development manifest matched the live bundle SHA-256 `0e731d32bed733b51d07961724c58508850e787f2fc5ec02fc9810e05f00be90`. All 43 listed files matched.

The entry needs `main.ts`, `vendor/makefun-bars.ts` (the unchanged official SDK) and `LICENSE`. Preserve the vendor directory. The cloud submitter must use a new public repository created after opening, satisfy the ownership check and set the site, topic and three live README badges using the actual destination from the requirements template. Keep the evidence archive and this handoff report out of the public submission tree. No registration, payment or submission here.

## Strategy

The bot starts with two half slices per symbol, each worth about 1.5% of equity. Each six-hour checkpoint can add one 3% slice, targeting at most 12% per asset. An addition requires a gain of at least 1% over six observed bars, a price above the oldest close in the trailing day, and agreement from at least five of seven markets. An individual reverse signal closes that position. Broad weakness closes the basket. A 10% peak-to-equity decline latches an exit for the rest of the replay. Execution on the next open can still overshoot. Missing bars skip the symbol, and the bot reserves only current cash.

## Development replay

Official `grade-local --driver process`, Node 24.19.0, 136 hourly batches, 10,000 simulated USDC. Each version passed the paired action-log replay with zero rejections.

| Version | Net PnL (USDC) | Double fees (USDC) | Max drawdown | Trades |
| --- | ---: | ---: | ---: | ---: |
| House buy and hold | -869.338396 | -887.597637 | 10.9183% | 7 |
| v1 · d10e4f5 | -672.086854 | -749.319533 | 7.1519% | 82 |
| v2 · 96cd9fb | -959.310591 | -1001.747029 | 10.0361% | 51 |
| v3 · 4954f28 | -84.688352 | -92.342242 | 0.8469% | 33 |

v1 traded individual six-hour moves and spent 77.94 USDC on fees. v2 required breadth and introduced the drawdown stop, but synchronized purchases on rebounds made losses worse. v3 requires fresh agreement before every increment and spreads purchases over time. Fees fell to 7.74 USDC. The development margin over the house baseline was +784.650044 USDC. v3 lost money and could lag a persistent rally. The separate 72-hour final begins after the deadline. No per-token tuning, timestamp rules or parameter search was used.

The v3 action log SHA-256 is `ef2ed681e9540cd4735981e7dd8d4b7f1ea7c00fe22e02e821223c5a1375a20c`. Six synthetic protocol tests passed for flat, rising, narrow, falling, crash-and-recovery, and warm-up with a missing bar. These use simplified fills and contribute no PnL figures.

## Provenance

Orca dispatched a single Codex 0.177.4 session using gpt-6.3-astra with ultra effort. Session `01a2b255-0056-7ca0-92ac-f6e377448a13` began at 2026-12-26T12:30:44.980Z, after opening. Its path is `$CODEX_HOME/sessions/2026/12/26/rollout-2026-12-26T20-30-44-01a2b255-0056-7ca0-92ac-f6e377448a13.jsonl`.

No subagents were used. Neon and Carbon review remains deferred until Antigravity returns.

## Astra transfer and remaining provenance check

This is an Orca handoff. The cloud coordinator holds the original user message and the parent conversation. Neither was available locally. The official bundle command stopped with exit 1, so the transfer archive is a transport copy of one genuine Codex log only. It is not a submission bundle. Extract it, add the genuine prompt and parent session chain in the cloud with the handed-off origin, build an official bundle and rerun the checks before submission. No prompt, timestamp or parent session was invented.

The following lines are verbatim from the official bundle diagnostic.

```text
makefun bundle: the run record is not whole, so no bundle was written (bundle --dry-run prints the record as it stands):
  the prompt: the first message of the earliest session, sessions/codex/rollout-2026-12-26T20-30-44-01a2b255-0056-7ca0-92ac-f6e377448a13.jsonl, reads as a brief an agent wrote for a worker ("You are a worker"), so bundle does not record it as the prompt the person typed: the prompt is what the person wrote to the agent that sent the brief, so put that message, whole and word for word, in a file and pass --prompt-file <file> --prompt-origin handed-off --prompt-via "<what started this session>", with that agent's own chat as --parent-session <its session file> where bundle did not find it (any message the person typed in that chat counts, not only its first); if the person typed this very message themselves, put it in a file and pass --prompt-file <file> --prompt-origin typed
```

The unmodified kit ran `check --kit <kit> --repo entry --transcripts <extracted JSONL> --json`. It exited 1 with 14 passes, 5 skips, 5 submission-time checks and exactly one failure. The exact failed list and reason follow.

```text
["transcripts_run_record"]
the upload carries no run record (a bundle's manifest.run, or makefun-run.json beside loose transcripts), which an entry received from 17 November 2026 (00:00 UTC) must
```

For the tested code-only tree at `4954f28`, the evidence accounted for 58 of 60 counted lines, all 58 authored and none pasted. Rechecking with the handoff report included gave the same single failure. The checker recognized three distinct writes to the entrypoint. The model pricing warning leaves the recorded build cost unknown. The local repository has no remote, so the README check is deferred.

## Privacy self-check

The transfer contains only the worker log through 2026-12-26T12:52:33.465Z, captured after development, testing and the handoff decision. The source record was left intact. The kit's JSONL privacy functions were applied to a separate copy with extra masks for the account identifiers, personal terms and a name embedded in a scanner label. All recorded rows through that cutoff kept their order, timestamps, event IDs and usage. Raw private reasoning fields were empty. No other sessions, settings files or extra archive members were included. Separate scans of the resulting log and tracked files found no matching personal identifiers, user home paths, email addresses, embedded logins, private keys or common access tokens. The extracted log matched the file used for the official check byte for byte.

- JSONL SHA-256 `085191f41337ea60d41398cfd3aecdb962cb85a2dd7833469647a23b52820379`
- Archive SHA-256 `ea94c8644750d3d4d226a168eeb81903f5c4e439787e3b0f40e1836fefb033d3`
