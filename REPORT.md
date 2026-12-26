# KenKen Cage Blitz — PAID PRE-RUN NOT SUBMITTED

The solver passed the three public files and all local tests. **Official
packaging is blocked by the missing run record.** No registration, payment,
wallet access, signing or competition submission took place. This transfer
is for evaluation. It carries no authorization to enter.

## What to extract

The solver-only commit is `bee1beb4c494e91fabc2ce72e294e4d103a35bd1`.
It contains `main.py`, `build.py`, `domains.txt`, `LICENSE` and
`.gitattributes` (723,362 bytes in all). The separate transfer commit adds
this report, the test evidence and a redacted worker archive. Exclude all
three from any entry. The dedicated local solver repository has no
transcript files in its working tree or its history.

## Official requirements checked on 26 December 2026

The [competition](https://make.fun/bounty/u-bryanphan-kenken-cage-blitz-fastest-arithmetic-grid-b0c50530)
was open. The [official listing](https://make.fun/api/competitions/u-bryanphan-kenken-cage-blitz-fastest-arithmetic-grid-b0c50530)
and [requirements](https://make.fun/api/competitions/u-bryanphan-kenken-cage-blitz-fastest-arithmetic-grid-b0c50530/requirements)
give a 0.95 USDC entry fee and a deadline of 28 December 2026 at
05:00 UTC (13:00 Shanghai). The 17 files in the
[development kit](https://make.fun/c/u-bryanphan-kenken-cage-blitz-fastest-arithmetic-grid-b0c50530/kit)
matched the SHA-256 values in its
[manifest](https://make.fun/api/competitions/u-bryanphan-kenken-cage-blitz-fastest-arithmetic-grid-b0c50530/kit).
The competition bundle digest is
`248720ce33f9aa3adbb8aad6d0b62b7968059051e8877a3646d81bb565379ffa`.

* The detailed file protocol takes precedence over the sample pipe.
  Python 3.13 with `-P -s` runs `/bot/main.py` from a separate directory.
  It reads the only `/input/<id>.in` and writes `/output/<id>.out`.
  The local process driver can set MAKEFUN_INPUT_DIR and MAKEFUN_OUTPUT_DIR.
  Each file has 1–64 uniquely solvable boards, side 3–8. Coordinates are
  zero-based and the output is one row-major digit string per board.
* Cells partition into cages in any order. Addition and multiplication
  cover 2–5 cells. Binary subtraction is absolute and division is exact
  with the larger value on top. Equality fixes one cell. Cells can be
  separated. A digit may recur in a cage across distinct rows and columns.
* The limits are 1.3 seconds per file including startup, one CPU, 1,024 MB,
  standard library only, offline and 1 MiB of repository content. Two
  executions must agree. All hidden cases must pass. The 12 fastest
  qualifiers plus ties advance to repeated CPU timing with a null control,
  a trimmed mean of five rounds after warmup and a one-round playoff.
  The rules use a one-sided 95% threshold to displace an earlier entry.
  The actual hidden inputs and server timings were unavailable.

## Versions and correctness

V1 commit `6b7f8738119b25e22517ee0854cbe73686c0888a` was built, graded
and measured first. It caches Cartesian products grouped by arithmetic
target and branches on the cage with the fewest compatible assignments.
Its original timing run started at 2026-12-26T14:11:57.299203Z and is
saved in `evidence/baseline.json`. The initial practice medians were
51.72 ms in process and 67.19 ms with startup.

V2 first landed at `bd35b4a`. It moves arithmetic enumeration to a
reproducible, puzzle-independent text index, propagates global row and
column constraints and uses bit operations on whole candidate lists.
Later revisions filter long lists in bulk, apply compulsory claims while
building subsequent cages and cache binary expansions. Regenerating the
index with `python3.13 -P -s build.py` in the solver directory gave identical
bytes. No build step is needed at runtime.

1. Each position and digit pair claims one bit for the row and one for
   the column. A tuple of length m must set 2m distinct bits. This test
   allows repeated digits precisely when they occupy different lines.
   For long domains, a byte per tuple flags any clash with occupied
   digits. The same flagged entries are removed from every position.
2. The intersection of a cage's masks gives its compulsory claims. Its
   union gives all possible claims. A bit missing globally rules out the
   branch. A bit supported by only one cage must be taken by that cage.
   Compulsory bits exclude all other cages. These operations can only
   remove choices that cannot contribute to a completion.
3. At a fixed point the search tries the surviving alternatives of a
   smallest domain. Cages with identical claim masks for every remaining
   tuple can use any such witness because other cages see only those
   claims. A full set of disjoint choices covers every cell and every
   line-digit exactly once. The search is exhaustive and can still be
   exponential in the worst case.

## Test evidence

Both commits scored 100/100 on all three official public files under
`grade-local --driver process`. The final clean commit passed both
executions and the kit's L1 regrade reproduced the result. Local result
SHA-256 is `1f02255b147cd7b84775c023f8584b0a312c1f17acd6073bf156348dbd63eff2`.

* A separate verifier checked all 144,247 ordered tuples in 2,166 groups.
  An independent Algorithm X implementation counts solutions up to two
  with candidate row IDs, using direct arithmetic, cell coordinates and
  sets of remaining constraints. It proved all 59 public puzzles unique.
  Another 708 checks shuffled cage and cell order.
* Seed 20261226 gave 256 additional unique boards in four batches, with
  278 ambiguous candidates discarded. These included eight boards without
  givens, 479 cages with repeats, 240 five-cell cages and 19 exact ratios
  of one. The loose stress batch also includes arbitrary disconnected
  shapes beyond those described in the hidden pack.
* Seed 20261227 gave ten synthetic files containing 534 unique boards.
  For side lengths 3 through 8 the respective counts were 14, 25, 54, 91,
  107 and 243, as in the published histogram. These files have their own
  cage and difficulty distributions. There were 764 ambiguous candidates
  discarded. Both generators checked the planted solution directly and
  retained only boards proven unique.

## Paired local timing

The table gives wall-clock milliseconds. Each file and mode had one
untimed warmup, then nine in-process or five fresh-process samples per
version in alternating order. In-process timing includes reading the
index, parsing and solving. Process timing includes interpreter startup
and file I/O. Every measured answer matched its reference byte for byte.
The last row sums ten per-file medians. It covers ten interpreter starts.

| Workload | V1 solve | V2 solve | V1 process | V2 process |
|---|---:|---:|---:|---:|
| Brief, 1 | 0.03 | 1.04 | 23.03 | 25.10 |
| Edges, 12 | 26.49 | 2.38 | 53.06 | 28.74 |
| Practice, 46 | 37.05 | 6.39 | 63.85 | 31.62 |
| Generated pairs, 64 | 18.34 | 6.80 | 41.87 | 31.50 |
| Generated mixed, 64 | 78.87 | 9.47 | 98.33 | 34.17 |
| Generated large, 64 | 67.75 | 7.77 | 94.06 | 33.87 |
| Generated loose, 64 | 69.69 | 11.20 | 91.87 | 36.63 |
| Synthetic, 534 | 751.41 | 81.20 | 973.53 | 337.36 |

The one-board sample is slower with V2 because of its fixed index cost.
The largest measured V2 fresh-process sample over all 17 files was
50.91 ms. Windows CPython 3.13.16 ran on one logical CPU with Node
24.19.0 for local grading. The kit names CPython 3.13.17 and Node
26.13.1 for the server. Local data cannot establish a final score,
ranking or prize.

To reproduce, put the three Python files from `evidence/` beside
`kit/` (unpacked), `v1/` and `entry/` (the respective Git trees above).
Run these commands in that working directory with a single CPU available.
The generators create `extra/` and the benchmark creates `scratch/`.

```text
python3.13 -P -s verify.py 64
python3.13 -P -s distribution.py
python3.13 -P -s bench.py paired 9 5 v1 entry
node kit/cli/makefun.mjs grade-local --kit kit --bot entry --driver process --json
```

## Provenance and limitations

Codex session `01a2b2af-3ae2-74f3-ad35-ae20b93fa925` began
2026-12-26T14:09:18.203Z (22:09:18.203 Shanghai).
Configured model=gpt-6.3-astra effort=ultra. The run used route=astra,
direct work by one worker with no subagents. Antigravity, Gemini, agy
and swarm remained off. Independent review is deferred until that
channel returns or a separate blind Astra review is arranged. The test
oracle was written by this worker.

The transfer-only `transcripts.tar.gz` contains a privacy-filtered
snapshot of this actual worker's session. It preserves the order,
event types, identifiers for source edits and original timestamps of
593 records through 2026-12-26T14:33:06.064Z. It excludes private
setup and reasoning, account and routing data, personal identifiers,
machine paths, unrelated output and environment commands. The source
log was left in place. Available RAM was 1.549 GiB immediately before
this lightweight archive. Archive SHA-256 is
`c75c63697decd54c0b5958a689a4f83b5cb2dcfdcd17f84f5845f04540c9b25e`.

The kit's local `check` examined the solver-only commit with the loose
JSONL from this exact archive. It passed the size, license, entrypoint,
source, authorship and revision checks. The checker credited 210 of 270
counted lines (77.7%), including 181 in main.py from eight messages. All
78 usage records were unpriced, a warning. Its only reported failure was
`transcripts_run_record`. Submission-only checks remain unevaluated. The
entry, evidence, report and decompressed worker snapshot were scanned for
credentials and private identifiers before transfer.

The official bundle command stopped at the missing verbatim initiating
prompt for a handed-off run. This worker received a dispatch. It cannot
provide the original person's words or the complete parent session chain.
No prompt, run record, parent session, timestamp or signature was invented.
The archive is unsuitable for submission. An eligible run would need
complete, authorized provenance and shareable setup, potentially a new
build. Any future entry would need a separate repository and a fresh
check of the site's requirements.
