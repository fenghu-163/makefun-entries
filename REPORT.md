# Weighted Sliding Tile Blitz — PAID PRE-RUN NOT SUBMITTED

**No registration, payment, wallet access or submission.** Both versions earned 100/100 locally on the two official public files. The final solver reduced the sum of seven median solve times from 139.47 ms to 52.78 ms. The official bundle command stopped for missing provenance. This transfer is for review only.

## Scope and rules

I checked the [competition rules](https://make.fun/api/competitions/u-zbgdsb-weighted-sliding-tile-blitz-least-cost-exact-0a9dcd2b), [requirements](https://make.fun/api/competitions/u-zbgdsb-weighted-sliding-tile-blitz-least-cost-exact-0a9dcd2b/requirements) and [development kit](https://make.fun/api/competitions/u-zbgdsb-weighted-sliding-tile-blitz-least-cost-exact-0a9dcd2b/kit) for [Weighted Sliding Tile Blitz](https://make.fun/bounty/u-zbgdsb-weighted-sliding-tile-blitz-least-cost-exact-0a9dcd2b). The entry fee is 0.40 USDC. The published deadline is 28 December 2026 at 05:00 UTC, 13:00 Shanghai time. The development manifest matched the tarball manifest and all 15 listed files matched their sizes and SHA-256 values. Competition bundle SHA-256 `d9f1d37bc19f382f655b42f2967d3a4a30280aa8bb7c5f6828eb121d1123ad8d`.

Run `python3 -P -s main.py` with one file `/input/<id>.in`. The program writes `/output/<id>.out`, one exact decimal cost per puzzle in order, including zero for solved boards and −1 for unreachable boards. For local testing the process driver may set `MAKEFUN_INPUT_DIR` and `MAKEFUN_OUTPUT_DIR`. A batch starts with a puzzle count. Each puzzle gives width 3 or 4, a row-major permutation with 0 for the blank, and positive costs indexed by tile number starting at 1. Each orthogonal slide incurs the moved tile’s cost. The ordered goal has the blank last.

The limit of 1.5 seconds includes interpreter startup for the whole file. The server allows one CPU, 1024 MB, standard-library Python 3.13, no network and a 1 MiB repository. All ten hidden files must pass with deterministic output. Each holds 5–111 puzzles. Ranking uses repeated CPU times adjusted by a null control. No hidden data or server timings were available.

## Algorithm and proof

V1 used a packed integer board, a binary heap of individual states and a best-known cost dictionary. It updated weighted Manhattan distance on each move. I benchmarked it and ran the official local grader before implementing v2.

1. Count inversions among numbered tiles modulo two. Horizontal slides preserve their order. Vertical slides cross two other numbered tiles on width 3 and three on width 4. The sliding-puzzle reachability criterion therefore requires even inversion parity on width 3, and odd parity of inversions plus the blank’s one-based row from the bottom on width 4. The code uses an equivalent top-based expression.
2. Let H be the sum over tiles of their Manhattan distance to home times their price. A move of price w changes H by exactly ±w. Consequently the actual path cost plus the current H always equals the initial H plus twice the sum of prices of moves away from home. At the goal H vanishes. Minimizing this sum of detours gives exactly the minimum cost requested.
3. V2 uses Dijkstra’s algorithm with transformed arc costs of zero for a step toward home and w otherwise. A stack drains the current cost level, including new zero-cost continuations. A heap stores only the distinct higher levels, with pending states grouped by level. The first expansion of a board is final since all transformed edges are nonnegative. Every last step to the goal must reduce H. Finding the goal within the current level therefore certifies the answer immediately.
4. Omitting an immediate undo is safe because it would return to a predecessor already reached more cheaply in the original metric. Static directed edges precompute the XOR swap, the direction of improvement and all allowed continuations. The final revision shares these edges across puzzles and caches a tile’s destination bucket for the current level. The solver uses no search budget or precomputed test answers. Search time and memory still depend on how many states precede the optimal level.

## Verification

The development command inside the verified kit was `node cli/makefun.mjs grade-local --kit . --bot ../entry --driver process --json`. V1, the first v2 and the final code each passed both public files, including the 20-board practice batch. Final local reproduction succeeded. Result SHA-256 `0067a96e45e1b54fbf9616aaf992fad4ed5211556794ee6fdf266b8c85a689cb`. The local Windows driver used CPython 3.13.16 and Node 24.19.0. The server specifies Python 3.13.17 and Node 26.13.1.

- An independent tuple-based A* implementation recomputed the heuristic from all positions and checked parity by permutation of all cells including the blank. It agreed on 162 small and 54 large boards across all seven timing batches, plus 24 additional solvable 4×4 boards shuffled 46–70 steps.
- Independent reverse Dijkstra settled all 181,440 reachable 3×3 boards under each of two weight vectors, and the first 40,000 reachable 4×4 boards under each of two weight vectors. V2 matched 444 and 804 lookups respectively, including maximum settled cost and the goal in each run. Swapping labels 1 and 2 in every reachable small board yielded all 181,440 unreachable 3×3 boards. V2 rejected them all. It also passed 1,000 random unreachable cases and 32 exact comparisons with tile prices above 2^70.
- A breadth-first checker minimized cost among paths of minimum length. For the rows `2 5 3 / 4 1 6 / 7 0 8` with prices `1 2 5 100 3 4 999 1`, the cheapest nine-move solution costs 2,206. Reverse Dijkstra and v2 both obtained 238 when allowed more moves.

## Single-core timing

Median milliseconds across five warmed, in-process passes per batch. The last column is a separate process test including interpreter launch and file I/O. Each version and the empty control ran once in each of the six possible launch orders per file.

| Batch | Boards | V1 | First V2 | Final V2 | Final cold median |
| --- | ---: | ---: | ---: | ---: | ---: |
| Official example | 3 | 0.008 | 0.022 | 0.007 | 36.438 |
| Official practice | 20 | 22.770 | 9.186 | 8.293 | 33.782 |
| Small walks | 111 | 14.589 | 8.163 | 6.451 | 30.723 |
| Small shuffles | 36 | 20.490 | 8.667 | 7.995 | 33.349 |
| Large walks | 30 | 11.755 | 6.401 | 4.858 | 29.776 |
| Large nonreversing walks up to 48 | 8 | 25.722 | 10.923 | 9.846 | 35.743 |
| Large nonreversing walks up to 70 | 8 | 44.134 | 17.132 | 15.328 | 41.590 |
| Sum of unrounded medians | 216 | 139.469 | 60.495 | 52.777 | — |

The five synthetic batches used seed 26122640 with prices from 1–9, 1–20, 1–100, log-spread 1–1000 and mostly 1–5 with some 50–500. To model bounded work, I kept only solvable cases meeting v1 search budgets of 1,200, 2,700, 3,800, 13,000 and 16,000 discovered boards respectively. The batches were frozen before v2. For three further batches of eight difficult 4×4 boards, seed 896 produced 24 cases in 100 attempts under a 65,000-board v1 budget. These selection limits apply only to test generation.

Final cold medians for the extra batches were 81.953, 52.944 and 58.016 ms. Across all ten files the slowest of 60 fresh v2 processes took 86.076 ms. All 120 solver runs matched expected bytes. Aggregate process CPU over 60 launches each was 1,046.875 ms for the control, 3,968.750 ms for v1 and 2,328.125 ms for v2. Windows CPU counter granularity, local load and synthetic case selection limit comparisons with server ranking. During tuning a variant name overwrote the local benchmark launcher. I restored it from the real session, renamed the variant and reran the measurements. Entry sources were unaffected.

## Provenance and handoff

- `route=astra` · Codex 0.177.4 · OpenAI `gpt-6.3-astra` · effort `ultra`. Native session `01a2b2c2-be13-7ca1-8955-9b3161d797b3` started at `2026-12-26T14:30:37.041Z` per session metadata. Single logical processor. No helper workers or Antigravity/Gemini sessions were launched. Independent review is deferred until Antigravity returns.
- V1 `8ea3a25104f852e7be4033a655738af2e8026c42` · first v2 `afe277f06149536b5f28272bba0f6662196fe429` · final solver `47cad9d05266459307f7129f375402f398dbde55`. Final main.py SHA-256 `524fa62132e0ce923b126d242bb965ad1eef51ac0147537f117ccabe5df9b1f6`. The clean entry commit contains only `main.py` and the MIT `LICENSE`, totaling 4,781 bytes. The transfer tip adds this report and the archive separately.
- I reported 1,777 MiB of free physical memory before packaging and measured 1.786 GiB at archive creation. The handoff archive contains the first 501 real native events through `2026-12-26T14:55:25.272Z`, preserving order and timestamps through the final tests. Private instructions, internal reasoning, account and host details, routing identifiers, and unrelated workspace data were withheld. Original logs were left untouched. Local pattern scans and an archive readback checked for sensitive data. Standalone gitleaks was unavailable.
- Official `bundle` exited 1. A handed-off run requires the original human prompt via `--prompt-file`. This worker received an Orca dispatch and could not establish the original human words or parent chat. No substitute prompt or run record was created. The separate `check` on the worker archive exited 1 with 15 passes, 6 skips, 5 checks deferred to submission and one failure, `transcripts_run_record`. It recognized one Codex session, 90 of 98 counted lines as authored, and three edits. It warned that usage was unpriced.
- **Do not submit this review archive.** The coordinator must resolve original run evidence, including parent context and required setup records, and recheck eligibility before any paid decision. The worker did not enter the competition.
