# Knight Moves Blitz — PAID PRE-RUN NOT SUBMITTED

**Transfer only. The solver passes public grading. The evidence fails intake.**
No account registration, payment, wallet access or competition submission took place.
Only `main.py` and the MIT `LICENSE` belong in the solver repository. The
archive here is a privacy-filtered worker excerpt for handoff. Keep it outside
any entry. No official bundle was produced.

## Official contract

The [competition rules](https://make.fun/api/competitions/u-kiencx-knight-moves-blitz-fastest-exact-python-c72472e8)
and [requirements](https://make.fun/api/competitions/u-kiencx-knight-moves-blitz-fastest-exact-python-c72472e8/requirements)
listed an open competition with an entry fee of USD 1.40 and a deadline of
2026-12-28 04:00 UTC (12:00 Shanghai). All 17 unpacked files matched the
[official kit manifest](https://make.fun/api/competitions/u-kiencx-knight-moves-blitz-fastest-exact-python-c72472e8/kit)
in byte count and SHA-256. The competition bundle identifier was
`c002703955de7a163a1ee75671bd49b3063257930d28678538fcbae7bef8295d`.

The detailed grading rules supersede the short brief on I/O. Run
`python3.13 -P -s /bot/main.py` with the sole `/input/<id>.in` file.
The program writes `/output/<id>.out`. The local process driver may point
MAKEFUN_INPUT_DIR and MAKEFUN_OUTPUT_DIR at separate directories. The file
contains 1–50 boards, 3–100 rows and columns each. Each answer is a decimal
minimum move count or -1 if unreachable, one per line. The wall limit is
2 seconds per file including launch, with one CPU, 1024 MB, standard library
only, no network and a 1 MiB repository limit.

## From V1 to V2

I committed and measured a level-by-level BFS on a padded bytearray before
writing the packed version. In that first run V1 took 65.2802 ms in process
and 89.6186 ms including launch on the public practice file. The tables below
use a subsequent comparison across all files. The local V1 commit was
`3b36b0a09fd02bf4b21364b33ebe2e439cac0912` with main.py SHA-256
`f4227ee1127809e716d747ef36ef894afa18681b95bc890231ea960d51929489`.
The measured local V2 commit was `cde602afb9d3a614aec55420b3ec975cfb96a09e`
with main.py SHA-256
`61730307af04f88d86940c7949fcc9e17a533e34e7f212b9740acf55ee172b28`.
After the transcript cutoff I removed one CR from the last line ending.
The syntax tree was identical. The transferred file is from local solver
commit `2cfb95d6cd6a8dddd9660b4050ac78ad23835ddc`, SHA-256
`7215325381b8ff7f1a3f7437601f2b85a1a93a7cff2e37be99a9a0fcc51bde8d`.
The two local histories are separate from the transfer commit.

V2 computes legal moves for an entire colour at once. Large, mostly blocked
boards whose average degree is close to two take a sparse path instead.
This choice affects speed only. Neither routine depends on case IDs or
assumes the test generator produced a particular graph.

* The odd pitch p leaves at least two blocked guard columns between rows.
  Legal offsets are ±(p±2) and ±(2p±1). Each flips parity. The guards
  eliminate horizontal wrap and the valid-cell masks eliminate jumps
  off the ends. Dividing the flat index by two packs each parity separately.
* With p = 2h+1, the four positive offsets from even to odd become
  h−1, h+1, p−1 and p. From odd to even they become h, h+2, p and p+1.
  Reversing the opposite list gives each set of negative offsets.
  Shifting and masking therefore gives exactly one more legal jump.
* Swapping endpoints or reversing the board preserves distances. A final
  guard aligns the destination to the even plane. We check only lengths
  of the correct parity, in increasing order. Two extra moves along an
  edge and back preserve every reachable endpoint of a positive-length
  walk. An isolated start yields an empty set. Equality after two steps
  means the deterministic recurrence can never reach a new destination.
* The sparse branch checks isolated endpoints, then optionally prunes
  three rounds of nonterminal degree-zero and degree-one cells. No such
  cell lies inside a shortest simple path. Each four-bit count is at most
  eight, so adding six cannot carry into another field. Bit 3 tests degree
  at least two. Both endpoints are retained.
* Each remaining vertex has a byte of legal exits. Removing the reverse
  edge forces any simple route up to the first fork or dead end. At a
  fork, FIFO search labels vertices on discovery. A degree-two vertex
  discovered from a parent has at most one new neighbour. The queue root
  examines all exits. Revisiting the forced prefix cannot improve a route.

## Verification

Both V1 and final V2 passed **3/3, 100/100** with the kit's local process
driver. Replay matched. These are local correctness scores. The final
solver passed 21,620 comparisons in the ordinary selection mode.

| Test group | Boards |
| --- | ---: |
| Every ordered S/G pair and every other blocking pattern on 3 by 3 | 9,216 |
| Strips and their transposes | 4,704 |
| Seeded small boards | 4,200 |
| Seeded large boards and endpoint-swapped rotations | 2,700 |
| Corridors, turns, broken paths and transposes | 356 |
| Synthetic file tests | 363 |
| All three official public files | 81 |

An independent BFS starts at G and uses two-dimensional bounds and
squared displacement five. Official reference outputs supply the public
answers. Synthetic generators use seeds 832185 and 211. Random board
checks use 891101. A second run on 13,660 boards forced the packed
routine and all four combinations of corridor direction and pruning
(seed 234359 for its random boards). All 68,300 calls agreed, including
6,396 unreachable boards. The two suites overlap.

## Single-core timings

Windows, Ryzen 9 7940HX, one pinned logical CPU and CPython 3.13.16.
The kit lists Python 3.13.17 and grader Node 26.13.1. Local Node was
24.19.0. In-process medians include parsing and answer formatting after
one warm-up, seven V1 runs and 21 V2 runs. The fresh-process measurements
include Python launch and file I/O with closed stdin, a different working
directory and byte comparison after timing. One warm-up precedes five
launches per file. The middle three measurements are averaged separately
for elapsed and process CPU. Windows CPU ticks were 15.625 ms.

| Public file | V1 solve ms | V2 solve ms | V1 elapsed ms | V2 elapsed ms | V1 CPU ms | V2 CPU ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Brief, 3 boards | 0.0073 | 0.0052 | 22.18 | 23.26 | 15.63 | 20.83 |
| Edges, 40 boards | 4.4892 | 0.2862 | 26.76 | 24.00 | 15.63 | 15.63 |
| Practice, 38 boards | 63.6389 | 2.0282 | 88.43 | 27.04 | 83.33 | 20.83 |

| Synthetic file | Boards | V1 solve ms | V2 solve ms | V2 elapsed ms |
| --- | ---: | ---: | ---: | ---: |
| 40–62% blocked | 40 | 32.66 | 2.91 | 27.73 |
| Forks and broken routes | 36 | 18.91 | 6.89 | 31.83 |
| Paths 1,778–1,938 moves long | 32 | 27.13 | 6.51 | 31.02 |
| 100 by 100, 500,000 cells in total | 50 | 153.00 | 5.30 | 30.28 |
| Nearly open corners | 34 | 132.64 | 3.14 | 27.60 |
| 68–95% blocked | 42 | 2.43 | 2.24 | 26.80 |
| Thin strips | 50 | 5.45 | 0.95 | 24.38 |
| Branching trees up to 1,672 moves | 40 | 53.50 | 18.24 | 45.72 |
| Isolation, cuts and gaps | 39 | 85.50 | 2.82 | 27.04 |

The slowest individual V2 launch in this sweep took 46.78 ms. The smallest
public file had slightly higher elapsed time in V2. Startup dominates short
cases. No null control was deducted. The official final tests ten hidden
files, requires all answers, selects contenders and compares net CPU using
repeated runs and a 95% confidence rule. Local figures cannot establish a rank.

After LF normalization I reran the full 12-file V2 timing sweep, the
official grade, the transcript check and the bundle command. Answers and
verdicts matched. Practice took 2.0731 ms in process, 27.0156 ms with
launch and 26.0417 ms CPU. The slowest launch across all files took 49.56 ms.

## Provenance and blockers

Route=astra. Configured model=gpt-6.3-astra effort=ultra. Direct worker,
Codex session `01a2b29d-aa79-74b0-81cb-182eafdbade7` started
2026-12-26T13:50:07.130Z (21:50:07.130 Shanghai). No subagents,
Antigravity, Gemini or swarm. Independent review is deferred.
Available RAM was 2.61 GiB before initial packaging and 2.212 GiB
before final transport packaging.

The transport archive holds one privacy-filtered JSONL excerpt from this
worker through 2026-12-26T14:11:12.466Z. It retains original timestamps,
selected commands, file changes, public updates and test results.
Local paths, personal identifiers, internal instructions, private reasoning,
unrelated output and other private context were excluded or masked. The
original log is unchanged. No initiating prompt, parent session, timestamp
or run record was invented. The archive is for handoff only. Its SHA-256 is
`aad7a0bc27b695f36a1ceafc98e4d2afee0e4f2d088e044828f9c7498010da16`.

The official handed-off bundle command exited 1. It required the original
person's typed words via --prompt-file. This worker received an Orca
dispatch and lacks the initiating human words and parent chain. The local
check of the committed solver with the loose worker excerpt also exited 1.
The source, license, size, entry point and transcript format passed. Three
checks failed.

* `thinking_reproduces` credited 0 of 171 counted lines. The excerpt
  includes real nested Codex writes, but the verifier credited none.
* `thinking_revised` could not trace two qualifying edits to the solver.
* `transcripts_run_record` found no official run record.

A future entry needs eligible, authorized build evidence and the actual
initiating chain. A fresh build in a supported environment may be necessary.
Check the destination repository's creation date, ownership, live README
badges and GitHub About separately before any authorized competition action.
This transfer grants no authority to register, spend or submit.
