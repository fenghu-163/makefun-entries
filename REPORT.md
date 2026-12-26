# PAID PRE-RUN NOT SUBMITTED

## Minesweeper Logic Blitz

**Transfer only.** No registration, fee payment, wallet access, signing or submission took place. The public [competition API](https://make.fun/api/competitions/u-bryanphan-minesweeper-logic-blitz-fastest-safe-cell-fd1e26af) listed a 1.85 USDC fee, opening on 2026-12-17 at 11:51:02 UTC and deadline on 2026-12-27 at 04:00 UTC (12:00 in Shanghai).

Only `main.py` and `LICENSE` belong in the entry. They total 7,746 bytes. This report and `transcripts.tar.gz` belong only to the transfer branch. The cloud operator handles any later official source bundle assembly and provenance checks. No official bundle was generated here.

## Official specification and results

All 17 files in the [public kit](https://make.fun/api/competitions/u-bryanphan-minesweeper-logic-blitz-fastest-safe-cell-fd1e26af/kit) matched the manifest hashes. The official process driver verified the kit and the dev pack. The competition bundle identifier is `b09d08245bcdb54e51c18dbd5fc640f117927c02ad063b5c1aa166326d5f5d75`. The downloaded kit archive has SHA-256 `eb599a7ed985c7eb9fd966eed0962add91aa396e8c2ba8caae4e628082c1d113`.

Python 3.13 runs the standard-library entry as `python3 -P -s main.py`. One input file contains 1 to 32 solvable boards with dimensions from 2 to 12. The solver reads the input directory and writes a corresponding output file, honoring the process driver's directory overrides. It also supports the manual standard input sample when the input directory is absent. It prints counts of forced mines then forced safe cells among the unknowns, considering every placement with the stated total. The wall cap is two seconds per file including interpreter startup. The server ranks qualifying entries on its own timed CPU runs.

All three tested commits scored **100/100** on the official public examples, with byte-identical L1 regrades. The two brief boards, ten edge cases and 28 practice boards also matched the published files byte for byte on each of seven fresh runs per file per version. The local command was `node kit/cli/makefun.mjs grade-local --kit kit --bot entry --driver process`. The final local result digest is `9b5f2b74b11975b1b7de05dc2b5281225b7e270ddbdcc9414691edf3cbd189a6`.

| Version | Local entry commit | Practice CPU ms | Batch wall ms | Fresh wall ms |
| --- | --- | ---: | ---: | ---: |
| v1 | `41aac825bce8703709022be3c3336c2d05f97761` | 31.2500 | 31.8366 | 60.5636 |
| v2 | `7d98d24d40c223e3e5950de21de34f22ece4ee4d` | 2.6786 | 2.6361 | 29.3419 |
| Final | `16cdc14d2330b5d9a4572dec6d3ec5829e861b1e` | 2.0833 | 2.2220 | 29.0063 |

Each value covers all 28 practice boards. CPU is the median of seven process CPU samples divided by the number of warm batches per sample (14, 175 and 210 respectively). The Windows CPU clock is coarse. Batch wall time is the median of nine groups of four calls using an in-memory input including parsing and output formatting. Fresh wall time is the median of seven separate launches from another directory including file I/O and interpreter startup. Each run used one logical CPU, local CPython 3.13.16 and Windows. The local CLI used Node 24.19.0. The server uses its own Linux sandbox and pinned runtime. No hidden tests, server clock measurements or ranking estimates are available.

## Algorithm and validation

V1 used component-wise binary DFS with guarded counters and a union and intersection of layouts for each reachable mine total. Its measured baseline was recorded before v2 was written. V2 groups cells that touch identical clues and searches only their mine counts. A mixed group can witness either value for each member by permuting cells. Every state packs both remaining capacities of every clue and the mine count used so far. Two prefixes with the same state admit precisely the same continuations, so their possible-mine and possible-safe witnesses can be merged by bitwise union. The final version builds components in a greedy clue order, favors small additions to the frontier, and specializes one-cell transitions.

Prefix bitsets preserve all reachable totals, including gaps. A backward sweep retains witnesses only for totals compatible with the other components and the unrestricted cells. An unrestricted cell is forced only if every allowed remainder fills the entire pool or leaves it empty. There is no search cutoff in the entry. As with other exact searches, adversarial inputs could require many states.

An early v2 bit-order error was caught by the public edge file and corrected before measurement. An independent combinations oracle agreed on 1,428 distinct small cases, including all 416 boards obtained from the 729 ternary layouts on a 2 by 3 grid. A separate row-by-row solver using byte-string residuals, without component decomposition, agreed on 320 generated boards. All 320 also passed rotation checks. A preliminary v1 cross-check stopped at a 150,000-call test budget on 51 of them, all covered by the independent sweep. Ten synthetic batches of 32 boards had final warm wall medians between 0.80 and 28.85 ms. The maximum over seven timed runs per synthetic batch was 28.94 ms.

## Provenance and preflight

- Route `route=astra`, OpenAI `gpt-6.3-astra`, effort `ultra`, Codex CLI 0.177.4. One directly executing worker, no subagents or swarm. Neon and Carbon review deferred until Antigravity returns.
- Codex session `01a2b279-ca6a-7400-b349-33b3d8a817e0` started at `2026-12-26T13:10:56.042Z`. The transfer holds a snapshot through `2026-12-26T13:25:03.289Z` of the actual rollout. It contains 403 JSONL records under `sessions/codex/rollout-2026-12-26T21-10-56-01a2b279-ca6a-7400-b349-33b3d8a817e0.jsonl`. Packaging and push operations after the snapshot are outside the archive.
- The official `bundle` command exited 1. The first message was recognized as an Orca worker handoff, so the original person's opening request could not be inferred. No prompt or parent session was invented.
- The official `check` on the clean local entry commit with the loose redacted session exited 1 with 15 passes, six skips, five submission-time checks and one failure, `transcripts_run_record`. Authorship was credited for 167 of 170 lines (98.2%), all authored, zero pasted. Five entrypoint writes were recognized. Timestamps, recording, revision and own-work checks passed. Unpriced usage was a warning. Any later submission requires genuine upstream provenance and a successful recheck.
- The transfer copy uses the kit's built-in redaction plus masking for private account data, instructions, opaque runtime fields, local paths and unrelated workspace details. The original log was left intact. The five solver patch inputs and all record timestamps were compared against the original. Gitleaks was unavailable. Local identity and credential-pattern checks were used, together with a single-member archive check and a four-file transfer allowlist.

| File | SHA-256 |
| --- | --- |
| `main.py` | `398517f760d6c9d3e012aaaebe72abc98b71098feb358b972b848585f55d87ae` |
| `LICENSE` | `291c56be9c23e12f728aaae0387f528b260627e9859a2e9f9b42d6723253f298` |
| Redacted JSONL | `251e066e79fe64c07db60be662c5bae2fdc29886f8f3d88c3a313f9ffa21ca0d` |
| `transcripts.tar.gz` | `66c283c56f690600fdc3b17ff29f6824165afd65e650a1a07d9a222cab1a50d1` |
