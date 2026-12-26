# KenKen Blitz — PAID PRE-RUN NOT SUBMITTED

Only the owner decides whether to enter. No registration, payment, signing,
wallet access or submission was performed. This handoff is for evaluation.
**The transcript gate remains blocked.** A passing solver does not establish
entry eligibility or predict a prize.

## What to extract

The solver-only Git commit is `5194cb6afdde966941fab99f59b83a58a64bd182`.
Its five files total 757,094 bytes. This handoff adds the report, a
privacy-filtered worker snapshot and an evidence folder in a separate
commit. Keep those additions outside any entry. The solver repository is
clean and contains no session files.

* [Official competition](https://make.fun/api/competitions/u-anhtan7d123-kenken-blitz-fastest-exact-solver-in-1db7f43b)
  and [requirements](https://make.fun/api/competitions/u-anhtan7d123-kenken-blitz-fastest-exact-solver-in-1db7f43b/requirements)
  were open when checked. The fee is 1.75 USDC and the deadline is
  2026-12-28 04:00 UTC, noon Shanghai time.
* All 17 files of the [downloaded kit](https://make.fun/c/u-anhtan7d123-kenken-blitz-fastest-exact-solver-in-1db7f43b/kit)
  matched the [manifest](https://make.fun/api/competitions/u-anhtan7d123-kenken-blitz-fastest-exact-solver-in-1db7f43b/kit)
  by SHA-256. Its competition bundle identifier is
  `9b45d7bc43e7e86400f6e7a2d27dad04fcfd1273172050d97aad1faa81d20058`.
* The detailed rules require file I/O. The command
  `python3.13 -P -s /bot/main.py` reads the only `/input/<id>.in` and writes
  `/output/<id>.out`. The process driver can set MAKEFUN_INPUT_DIR and
  MAKEFUN_OUTPUT_DIR. Each file holds 1–500 puzzles, each with one
  solution. The cap is 2 seconds including interpreter startup, one CPU,
  1,024 MB, standard library only, offline. The source tree limit is 1 MiB.
  Every case must pass with identical bytes on repeat runs.
* Official final timing uses net CPU after a null control, a 15-entrant
  contender cutoff, a trimmed mean and a playoff. The published rules
  describe 1,844 hidden puzzles across ten files. None were accessible.

## Algorithm and evidence

V1 commit `a81ee6ea9110c9c707b3dd7eaf3ecd8708170364` was built, graded
and measured before V2. It cached arithmetic tuples from Cartesian products
and recursively tried a cage with the fewest compatible assignments.
The first timing file records 2026-12-26T13:33:24.128481Z. Its main.py
SHA-256 is `58fc0b807b1d653090b6fa2613764c6b31d94367b832f4ab457143bc6b72c691`.

V2 precomputes arithmetic domains, filters batches of assignments in
parallel with byte translation and integer intersections, and propagates
mandatory and uniquely supported row/column digits before branching.
Run `python3.13 -P -s build.py` from the solver directory to regenerate
the committed ASCII table. Regeneration matched the Git version. The
builder takes no puzzle data. Runtime needs no setup.

* Any connected cage with at least three cells has a cell adjacent to
  two others. Reorder three cells around such a centre. The arithmetic
  operators on these larger cages are symmetric, and the centre's digit
  differs from both neighbours. Binary cages lie on one line and use
  absolute difference or an exact integer ratio where applicable.
* Each cell-digit contributes two bits among 72, one per row-digit and
  column-digit pair. A filling of k cells has 2k distinct bits exactly
  when it repeats no digit within a line. Nonaligned repeats are legal.
* The intersection of a cage's surviving masks is mandatory. Its union
  lists possible claims. A digit with no supporting cage on a line is
  impossible. A single supporting cage must cover that digit. Every
  deletion follows one of these necessary conditions. At a fixed point
  the solver branches on a smallest remaining domain and tries every
  option until a completion is found. The cages partition the cells, so
  disjoint masks for a full assignment imply a Latin square. Search is
  exhaustive in the worst case. No universal time bound is claimed.

Final main.py SHA-256 is
`c13211c7dc1d6177cc78a30e4b70bf154c553f9a80157e5f6d0d917a81a76a33`.
The table SHA-256 is
`48565cf2990bd4989aa7835dcb2eaf8d821de537484312b0d9e42607707e8feb`.

## Measured results

Both versions passed the kit's `grade-local --driver process` with
**100/100, 3/3 files and 330 puzzles**. V1 result SHA-256 was
`62a43877d8e090bc44658f22e6b3ddb097e1272cc41aa4efbd4ded967e8aaeb8`.
Final V2 was
`8102cbfe755ff4d30b98fce78184da8cd5b4c3f29bf0b0738383b3850c011c45`.

The table reports median local elapsed milliseconds. Paired fresh
processes include startup and file I/O, alternate which version goes first
and run each version ten times per case. The separate in-process columns
include compilation and initialization with a fresh namespace, over seven
V1 and 21 V2 trials. The V1 cold medians in the original pre-V2 benchmark
were 29.41, 97.88 and 118.28 ms in file order.

| Batch | V1 fresh | V2 fresh | V2 fresh max | V1 compile + solve | V2 compile + solve |
|---|---:|---:|---:|---:|---:|
| ex1-format, 6 | 29.39 | 27.93 | 30.69 | 3.47 | 3.67 |
| p1-practice, 234 | 98.56 | 37.96 | 57.14 | 68.04 | 13.49 |
| p2-practice, 90 | 118.37 | 34.27 | 35.62 | 89.61 | 9.84 |
| Generated unique, 500 | 225.09 | 47.26 | 48.06 | — | — |

All paired results matched, byte-for-byte on the public references and
token-for-token on the generated answers. Windows CPython 3.13.16 and
Node 24.19.0 ran locally on one logical CPU. The kit identifies Python
3.13.17 and Node 26.13.1 at release. Local wall times cannot be compared
directly to server CPU scores.

The independent checks exhaustively compared 109,000 arithmetic tuples
in 1,109 groups, then verified 2,640 reordered public puzzles and 3,000
random puzzles (seed 20261226). The latter include 351 without givens,
4,014 cages with repeated digits and 912 six-cell cages. A separate
set-based Algorithm X enumerator found 500 unique puzzles among the
first 1,456 generated. The 956 others had at least two solutions. Only
the 500 unique ones were used for the extra batch, with 180, 168 and
152 boards of sizes 4, 5 and 6 respectively. All answers agreed.
An early propagation error failed format examples when a newly settled
cage overlapped earlier candidates. Counting that overlap fixed it.
All checks above were repeated on the final solver.

To reproduce, copy the scripts in `evidence/` to a working directory
beside subdirectories `kit/` (unpacked), `v1/` and `entry/` (the two Git
trees above). Use Python 3.13 with `-P -s` for each script. Run
`verify.py 3000` before `paired.py`. The original in-process commands
were `bench.py v1 7 5 v1-times` and `bench.py entry 21 11 final-times`.
The three timing JSON files contain the samples.

## Provenance and limitations

Codex session `01a2b28a-c704-7740-a145-3fe2ac08845b` started at
2026-12-26T13:29:29.274Z (21:29:29.274 Shanghai).
Configured model=gpt-6.3-astra effort=ultra. The run used route=astra, direct,
single worker, no subagents. Antigravity, Gemini, agy and swarm were off.
Independent review is deferred until the other channel returns or an
independent Astra blind review is arranged. The test oracle was written
by this worker. Available RAM reported before packaging was 2.844 GiB.

The kit's local check of the solver commit and an earlier loose snapshot
of the same worker JSONL
credited 100 of 267 lines (37.4%), including 95 in main.py, and detected
three messages contributing revisions. The early check missed writes
through a wrapper and counted the generated table line by line. Later
direct patches implemented a block reader and a revised propagation loop.
Model usage was unpriced, a warning. The outstanding failure is
`transcripts_run_record`. The official bundle command with handed-off
origin stopped because the initiating person's verbatim prompt was
unavailable. The initiating parent chain is also absent. No prompt,
parent, signature, run record or timestamp was invented.

The requested `transcripts.tar.gz` is a transfer-only snapshot of this
actual worker's JSONL. It contains 620 events through
2026-12-26T13:52:12.953Z. Archive SHA-256 is
`3690ad2e9178bd2d4ac56238a072423d58aaa08d5770e40d89ec6d05582ebc79`.
The original remains untouched. The privacy check
preserved event order, types, call IDs and timestamps and masked private
setup, reasoning, personal and routing identifiers, machine paths and
unrelated output. Code and transfer contents were scanned for credentials.
The official CLI generated no eligible bundle. The privacy-filtered
snapshot cannot be used as a submission. An eligible run would require
authorized, complete provenance and shareable instructions, potentially
a fresh build. Any future entry would also need its own repository and
a fresh check of the site requirements. No entry action is authorized.
