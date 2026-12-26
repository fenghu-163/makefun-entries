# N-Queens Blitz — PAID PRE-RUN NOT SUBMITTED

No registration, fee payment, wallet operation or submission was made.
This branch is a transfer only. Keep the session archive outside the entry
when testing. It is unsuitable for a competition upload.

## Contract and provenance

The [official rules](https://make.fun/api/competitions/u-kiencx-n-queens-blitz-fastest-exact-solution-counter-a910d1cd)
and [requirements](https://make.fun/api/competitions/u-kiencx-n-queens-blitz-fastest-exact-solution-counter-a910d1cd/requirements)
were open at inspection. The entry fee is 1.40 USDC and the deadline is
2026-12-27 12:00 UTC (20:00 Shanghai). All 21 files matched the
[kit manifest](https://make.fun/api/competitions/u-kiencx-n-queens-blitz-fastest-exact-solution-counter-a910d1cd/kit)
by SHA-256. The competition bundle identifier is
`9aa579c0fa55464237c343ef62931bd7fb1e72584ac48aa1f479b604ffdd70f8`.

The detailed rules override the short description on I/O. Run
`python3.13 -P -s main.py` once per board. It reads the sole `/input/<id>.in`
and writes one decimal count to `/output/<id>.out`. The process driver can
set MAKEFUN_INPUT_DIR and MAKEFUN_OUTPUT_DIR. No network or dependencies.
The cap including startup is 2.4 s for N=12 and 1.3 s otherwise, one CPU
and 1024 MB. The repository cap is 1 MiB. The final ranks qualifying
entries on timed CPU after a null control, subject to the contender cutoff
and a 95% confidence rule. Local elapsed time cannot predict rank.

## Method and proof

V1 placed queens row by row, intersecting each allowed row with the
complement of three attack masks and counting the last row directly.
Its real benchmark preceded the index implementation. The local V1 commit
is `6ab075fd2b4e92365fd952eb37b47d131f10290e`. Its main.py SHA-256 is
`61ca3ef86edf3cf6788276fb650c583d0d1c52749236a3783f302c8134eebf5f`.

V2 indexes the entire legal placement space for each N, independent of any
test inputs. Run `python3.13 -P -s build_tables.py` offline to reproduce all
nine ASCII files (209,754 bytes). They are ready to read as committed.
The timed program needs no setup. The final main.py SHA-256 is
`ba6b8fc134f2345b4d86862905748e1bf59633847db7ecd65e69925efe477807`.

* For N from 4 through 12, a legal board and its left-right reflection
  differ. The first queen off the centre column chooses the representative.
  At most one queen lies on the centre column, so the first two rows suffice.
* Every placement has a unique bit. Its mirror has the same bit position
  in the opposite byte of each record. The middle column of an odd board
  includes both orientations. Reading a folded cell in the opposite byte
  order recovers the corresponding right-hand cell exactly.
* Six interleaved data bits and a fixed marker give printable bytes, checked
  by the builder. For nonempty forbidden sets the union has one marker per
  byte. Removing those markers from its population count counts each
  excluded placement once, including boards hitting several blocked cells.
* An empty forbidden set leaves the whole population. Below N=4 the only
  possible placement is the lone queen on a clear 1 by 1 board. Fewer
  than N open cells also implies zero. No case identifiers affect the count.

## Measurements

Single logical CPU on an AMD Ryzen 9 7940HX, Windows, CPython 3.13.16
with `-P -s`. The kit documents a 3.13.17 container. Each of 12 synthetic
boards got a fresh process, closed stdin, file I/O and a different working
directory from the entry. After one warm-up sweep, discard the smallest
and largest of five whole-sweep values and average the other three.
CPU is child user plus kernel time with 15.625 ms ticks. No null deduction.

| Version | CPU per sweep (ms) | Elapsed per sweep (ms) | Slowest elapsed case (ms) |
| --- | ---: | ---: | ---: |
| V1 search | 1380.21 | 1455.68 | 224.89 |
| V2 five lanes, individual seeks | 218.75 | 291.93 | 41.90 |
| V2 five lanes, whole index | 234.38 | 280.89 | 40.93 |
| V2 six lanes, whole index | 223.96 | 275.07 | 41.44 |
| V2 final, bounded read and dense guard | 229.17 | 287.66 | 43.42 |

V1 CPU totals in ms were 1343.750, 1390.625, 1406.250, 1328.125, 1406.250.
Final totals were 234.375, 218.750, 203.125, 234.375, 234.375. The final
used about one sixth of V1 CPU. The coarse clock and process startup obscure
small differences among V2 variants. The final keeps the smaller index,
checks record framing and avoids per-cell system calls. A separate warm
in-process test included index loads but excluded startup and case I/O.
Median elapsed per 12-board sweep was 1148.944 ms for V1 and 0.472 ms
for final V2 over five measured batches, one sweep per V1 batch and 500
per V2 batch. These are local measurements on synthetic boards only.

The first five boards were clear N=1 and N=2, N=3 blocking (0,1) and
(2,0), clear N=11 and N=11 blocking exactly the cells where
`(19*r + 7*c + r*c) % 23 < 11`. They gave 1, 0, 0, 2680, 0.
The remaining boards had N=12 and these zero-based blocked cells.

| Blocked coordinates | Count |
| --- | ---: |
| (1,5) (8,3) | 11867 |
| (1,3) (1,4) (2,3) (2,4) | 9303 |
| Row 6, columns 4 through 9 | 8211 |
| (3,7) (4,8) (5,9) (6,10) | 9480 |
| (0,5) (0,11) (7,11) | 10612 |
| (6,6) (7,4) (4,6) (5,7) (6,5) | 9878 |
| (11,10) (5,8) (1,1) (4,11) (7,10) (9,2) | 8551 |

## Validation and remaining evidence

V1 and final V2 each passed all five official dev cases, 100/100, with
the kit process driver. The 12 by 12 practice result was 12023. All
measured runs matched byte for byte. Hidden tests and grader timings
remain unknown. Plain N=1 through 12 agreed with
[OEIS A000170](https://oeis.org/A000170/b000170.txt) at
1, 0, 0, 2, 10, 4, 40, 92, 352, 724, 2680, 14200.

An independent enumerator used absolute diagonal numbers. The plain-board
sets covered 18,105 placements in total. Every stored lane was decoded
and the resulting sets compared exactly, including padding and duplicates.
All 72,906 restricted-board comparisons passed. They include every forbidden
subset through N=4, 650 single-cell exclusions, whole rows and columns,
6,000 seeded random trials, forced unique boards and the benchmark cases.

Codex session `01a2b27a-96b2-7900-bef6-11178caf4aa3` started
2026-12-26T13:11:48.315Z (21:11:48.315 Shanghai).
Configured model=gpt-6.3-astra effort=ultra. Direct single-worker run.
Antigravity, Gemini, agy and swarm were off. Neon and Carbon reviews
are deferred. Available memory before transport preparation was 2.01 GiB.

The privacy self-check covers entry text and one actual worker JSONL
snapshot. Its public transfer copy masks personal and account identifiers,
local paths, private setup and reasoning, and unrelated workspace output.
The source log stays unchanged. No human prompt, parent chat, signature
or run record was synthesized. The transport contains no other session.

The local check of the solver commit and loose session passed attribution
and revision. The outstanding failure was `transcripts_run_record`.
The kit's handed-off bundle command requires the actual initiating human
message and the parent chain. They were unavailable to this worker.
The official bundler also refused the privacy-filtered instructions and
found no accompanying instruction files in the isolated check. It produced
no official archive. A valid entry would need eligible, authorized provenance
including the initiating chain and shareable instructions, potentially a
fresh build. Recheck the eventual repository, README and About separately.
No payment or submission is authorized by this handoff.
