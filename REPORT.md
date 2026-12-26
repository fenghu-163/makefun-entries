# 15 Puzzle Blitz — PAID PRE-RUN NOT SUBMITTED

**No registration, payment, wallet access or submission.** Both solver versions passed all four public cases for 100/100. The final solver passed 281,440 additional board replays. The official bundle command refused the incomplete run record. The transfer archive is for review only. A paid entry decision and any submission remain with the coordinator.

## Rules checked

The [listing](https://make.fun/bounty/u-kin-15-puzzle-blitz-fastest-exact-solver-wins-adbfbb02) shows a fee of 1.85 USDC and a deadline of 28 December 2026 at 09:00 UTC, 17:00 Shanghai. I checked the [competition rules](https://make.fun/api/competitions/u-kin-15-puzzle-blitz-fastest-exact-solver-wins-adbfbb02), [requirements](https://make.fun/api/competitions/u-kin-15-puzzle-blitz-fastest-exact-solver-wins-adbfbb02/requirements) and [development kit](https://make.fun/api/competitions/u-kin-15-puzzle-blitz-fastest-exact-solver-wins-adbfbb02/kit). All 25 files matched the manifest sizes and SHA-256 values. The competition bundle digest was `d51c3c4cc4993ac0363f64c5c8df0cae7db59eea280f23bfa98b794246d6af4a`.

The official rules override the listing's argument and stdout interface. Run `python3 -P -s main.py` from any working directory. The program reads the single puzzle at `/input/<id>.in` and writes a line of legal blank moves to `/output/<id>.out`. The local process driver can override both directories via `MAKEFUN_INPUT_DIR` and `MAKEFUN_OUTPUT_DIR`. Solved boards yield a single LF. Every board is solvable and has size 3 or 4. The judge replays every move and accepts any path to the ordered board. Shortest paths carry no bonus.

The rules allow Python 3.13 standard library, one CPU, 1024 MB, no network, 1 MiB of repository files and 1.8 seconds per case including startup. All ten hidden cases must pass. Ranking uses repeated CPU measurements adjusted by a null control. I had no hidden inputs or server timing results.

## Method and exactness

V1 ran breadth-first searches over the blank and a small group of target tiles while locking earlier groups. I benchmarked and graded v1 before building v2. V2 uses no online search. It sorts the permutation with short fixed walks on the grid.

1. Move the blank down and right to its goal. An even number of slides separates any two connected boards with the blank in the same cell because each slide changes the blank's checkerboard color. Each slide also swaps two entries. Solvability therefore guarantees that the remaining numbered permutation is even.
2. Use the cell directly left of the parked blank as the pivot. A tile at the pivot can be placed by swapping it with its own numbered cell. Follow the displaced tile until the pivot tile returns. For any other cycle, first exchange one cell of the cycle with the pivot. The same procedure then closes that cycle and restores the pivot. A cycle of length k costs k−1 swaps when it includes the pivot, or k+1 otherwise. Every visit to a target fixes it permanently except the temporarily borrowed start, which closes the cycle. The full swap count is even.
3. The buffer is the cell above the pivot. Write S(i) for a swap of i with the pivot, and B for the buffer swap. In execution order the first table realizes S(i) B and the second B S(j), so two consecutive words realize S(i) S(j). For the buffer index the empty word is correct since B B is the identity. The pivot's own index is never requested. Even parity leaves no unmatched B.
4. I found the walks by searching positions of the blank and three marked cells. A single lap of a 2×2 square rotates its other three occupants. Go to a suitable square, take the lap and reverse the approach, then remove immediate reversals. The resulting words restore the blank and every unmarked cell. A separate replay verified each word on uniquely numbered cells, including both directions and all 245 ordered pairs of indices across the two widths.

On a 4×4 board, at most 14 nonpivot tiles and seven nonpivot cycles give at most 21 words, each at most 34 moves. With the six-move prefix this conservative bound is 720 moves. The 3×3 bound is smaller. Nothing depends on a search cutoff or a particular input file name.

## Tests and performance

The development command from inside the verified kit was `node cli/makefun.mjs grade-local --kit . --bot ../entry --driver process --json`. The final code commit earned 100/100 with 4/4 cases and successful local reproduction. Its result digest was `ec941a719f2e7a7c7a5d2230a0a7313fc511fd7949b1e729cf569093e071d8a0`. This was the Windows process driver with CPython 3.13.16 and Node 24.19.0. The server specifies Python 3.13.17 and Node 26.13.1.

An independent checker stepped the blank on a grid and verified every move and the full final permutation. Reverse BFS from the 3×3 goal visited all 181,440 reachable boards up to depth 31. All solved, with at most 136 output moves. On 4×4, seed 20261226 produced 50,000 walks of 60–259 steps without immediate reversals, plus 50,000 shuffled permutations corrected for parity with the blank moved to each of the 16 cells in rotation. All solved, with at most 363 output moves.

| Single-core metric | V1 | First V2 | Final V2 |
| --- | ---: | ---: | ---: |
| In-process mean wall time per board, median over five blocks | 3,302.566 µs | 1.685 µs | 1.374 µs |
| Mean process CPU per board, median over five blocks | 3,295.898 µs | 1.569 µs | 1.367 µs |
| Repetitions of the 64-board pack per block | 2 | 1,400 | 5,000 |

The same 64 boards included all public cases, a depth-31 3×3, a solved 4×4 and 58 seeded walks (seed 150026). Each timed call copied the input list and checked answer equality. Every distinct answer was replayed independently before timing. The microbenchmarks exclude interpreter startup and file operations. CPU measurements have Windows timer quantization.

A separate comparison alternated the six possible orders of a do-nothing script, v1 and final v2 across ten boards, with 60 fresh processes per program. Median full launch wall times were 22.780 ms for the control, 27.003 ms for v1 and 23.435 ms for final v2. The slowest final v2 run took 41.187 ms. All solver outputs matched byte for byte on repeated runs. These wall times include launching the process and local filesystem effects. They cannot predict a server CPU rank.

## Provenance and outstanding eligibility

- `route=astra` · Orca-dispatched Codex 0.177.4 · OpenAI `gpt-6.3-astra` · effort `ultra`. Session `01a2b2af-f587-7a51-8ff0-7cec81669225` started at `2026-12-26T14:10:06.017Z` per its native metadata. The work used one logical processor. No helper agents or Antigravity/Gemini sessions were started. Independent review remains deferred until Antigravity returns.
- V1 `c800978d3097bb9366a34aa4b1ddbc5974d643da`, permutation solver `22b2dfcf1605e576bed2450762cd11195597639b`, fused blank alignment and alternating tables `25050b7f2b315dbc12dc6bbbed9c06a8c70fb0b2`, final input handling and documentation `77f9ee5e65ce9c913e70e72c41518e8fe09c3dc9`. Final `main.py` SHA-256 is `fbae77ee9d6d8ab223fd3c2eb9b8c983e276639737710b21df3e164c47c34325`.
- Available physical memory before packaging was 2.407 GiB. The local entry repository contains only MIT-licensed `main.py`, `LICENSE` and this report. Only the transfer branch adds `transcripts.tar.gz`. It holds a privacy-filtered snapshot of this worker's actual native events in order with original timestamps. The original log was left intact. Personal details, account and routing identifiers, private instructions and reasoning, host details and unrelated workspace material were withheld. Local scans checked the entry and transport for sensitive data. Standalone gitleaks was unavailable.
- The official `bundle` exited 1 and wrote no bundle. It found withheld system instructions and no attached instruction files. This dispatched session also cannot establish the original human prompt or parent chat. No invented prompt, run record or parent was supplied. The loose-session `check` exited 1 with only `transcripts_run_record` failing, 15 passing, 6 skipped and 5 deferred to submission. The final code passed authorship (42/62 counted lines) and revision (two recognized edits). The initial helper-mediated edits were not recognized by the kit. Later direct optimizations were recognized.
- **Do not submit the transfer archive as an official bundle.** The coordinator must resolve the original run evidence and repeat the eligibility checks before considering a paid entry. No official competition entry or external announcement was made.
