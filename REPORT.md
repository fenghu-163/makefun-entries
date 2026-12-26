# Rush Hour Blitz — PAID PRE-RUN NOT SUBMITTED

**No registration, fee payment, wallet access or submission took place.** The decision to enter belongs to the owner. The [official listing](https://make.fun/bounty/u-bryanphan-rush-hour-blitz-fewest-move-car-escape-742671b3) showed an entry fee of 1.85 USDC and a deadline of 2026-12-26 14:00 UTC (22:00 Shanghai).

The solver passed the official local development grade with **100/100, 3/3 files and 39/39 answers**. The transfer still lacks an eligible run record. No hidden tests or official CPU ranking were available.

## Specification and provenance

I checked the [competition API](https://make.fun/api/competitions/u-bryanphan-rush-hour-blitz-fewest-move-car-escape-742671b3), [requirements](https://make.fun/api/competitions/u-bryanphan-rush-hour-blitz-fewest-move-car-escape-742671b3/requirements) and [dev manifest](https://make.fun/api/competitions/u-bryanphan-rush-hour-blitz-fewest-move-car-escape-742671b3/kit). All 17 listed files matched their size and SHA-256. The competition bundle digest was `25e2c5b89cfeca9789dea77c3ce7d0143a14fd7631f4cf08d8781f02c656972a`.

Each 6×6 puzzle costs one move per vehicle per cell along its axis. The horizontal A on zero-based row 2 finishes with its right end in column 5. It stays on the board. The answer is 0 at the goal and −1 if unreachable. Each file holds 1–32 puzzles. The grader allows 2 seconds per file including startup, 1 CPU, 1024 MB, Python 3.13 standard library and a 1 MiB repository. Qualification requires exact answers on every hidden file. Ranking uses repeated CPU timing against a null control.

`main.py` handles the single `/input/<id>.in` file and writes one decimal integer per line to `/output/<id>.out`. It also honors the process driver's `MAKEFUN_INPUT_DIR` and `MAKEFUN_OUTPUT_DIR` overrides. The entry uses MIT licensing.

- Route `route=astra`, one Orca-dispatched Codex 0.177.4 session, OpenAI `gpt-6.3-astra`, effort `ultra`. Session ID `01a2b279-5f2d-7a22-878c-741b74e54171`. Recorded start `2026-12-26T13:10:28.545Z`.
- No auxiliary agents or Gemini/Antigravity runs. Neon and Carbon review remains deferred until Antigravity returns.
- V1 commit `ed455b48651234f6307421f39613e583f933189f` was benchmarked before developing v2. The projected search landed in `27e84abb98bc9011cbc1a056f0a572c99ebacabb`. Direct clearance and per-batch table reuse landed in `6b8cb197185ec3e2966afafb158ec5d3c07b5a6c`.
- Final `main.py` SHA-256 is `d831de9e34e428b6a5fee0fbac768aba52b597bb0b83c440f41073a0d7ae4641`. The official process grade at the last code commit produced `030f1006a41aef7ebb204ab8a104490f455f00027919e5d6f5540b2bd7bdc107`.

## Why the distance is exact

V1 used breadth-first search over tuples of offsets, trying all unit slides. V2 uses these reductions.

1. If A's corridor contains a horizontal car, the immutable order makes escape impossible. If the vertical blockers can all clear the row immediately at their individual minimum costs, their shifts commute in separate columns. Adding A's remaining distance attains a lower bound.
2. Each row of horizontal vehicles and each column of vertical vehicles has at most six ordered placements. A fixed-point pass adds a placement whenever an adjacent one is already possible and the perpendicular lane could leave the entering cell empty. All real paths survive this relaxation by induction. A is checked in every surviving placement of its row, including ones where a car to its left stays pinned.
3. Search the orientation with the smaller product of possible placement counts. Each edge slides one active vehicle one cell. For the newly occupied crossing, enumerate every possible split of the perpendicular vehicles to either side, including moves across a currently empty crossing. For each split, clip positions just enough to clear the crossing while respecting lane order. Reject a sweep through an active vehicle. Charge every displaced cell.
4. To see why this suffices, fix the sequence of active slides in any solution. Until the next slide, passive lanes are independent. That slide adds a constraint at just one crossing and releases another cell. The actual split at the new constraint is enumerated. The clipped pose lies coordinate by coordinate between the old pose and any feasible pose for that split. Every required swept cell must therefore have been available. Vehicles pushed left can move leftmost first and those pushed right can move rightmost first. Remaining displacement can be postponed until after the active slide at no added cost. Repeating this argument preserves an optimal path. If A is passive, its final clear run is charged in full.
5. The priority is slides paid plus A's remaining distance and the minimum vertical displacement to clear columns 3–5 on row 2. A's final slide from columns 3–4 to 4–5 requires all three columns clear of vertical traffic. Each independent lane distance changes by at most its slide cost. The resulting nonnegative priority increments are at most ten, so sixteen cyclic buckets suffice.
6. For fixed active occupancy, two passive arrangements can interconvert precisely when each passive vehicle stays in the same gap between active obstacles. Only a lone length-two vehicle can fit on either side of a particular obstacle, and only at lane index 2 or 3. A side bit records that choice. Within one component, total displacement is the exact conversion cost, computed by XOR and population count of unary offsets. An earlier label that can pay for the conversion within the new cost dominates it. Exhaustion proves impossibility. There is no depth, time or state cutoff.

## Verification

The official process driver ran on Windows with Node 24.19.0 and CPython 3.13.16, pinned to one logical CPU. The kit describes a Linux image with Python 3.13.17. Run from the unpacked kit with `node cli/makefun.mjs grade-local --kit . --bot <entry-directory> --driver process --json`. The public split earned 34, 33 and 33 points.

An independent reference moved literal characters on a 36-cell board. It checked all public and stress answers with forward BFS. For small components it enumerated all reachable boards and ran reverse BFS from every solved board. The final differential run used seed 2121, 1,500 components of at most 480 states, 1,500 additional starts, the public and stress sets and a regression case. The size filters only selected tests for the oracle. Automatic, forced-horizontal and forced-vertical search agreed on **219,671 distinct boards** including 51,070 impossible, 45,788 solved and 122,813 positive answers up to 53.

The tests caught an early false rejection where A could finish in four slides with another car pinned to its left. That case remains in the regression run. Exhaustive one-lane testing covered all eight length patterns, 24 poses, 214 legal starts with fixed obstacles, 418 dominance pairs and 896 projected destination checks. All passed.

## Local timing

Times below are milliseconds per file. Warm measurements include parsing and formatting in a running interpreter. Cold measurements launch a fresh `python -P -s main.py` outside the entry directory with closed stdin and compare exact output bytes. V1 public medians use seven warm and three cold runs. V1 stress measurements use three warm runs and one cold run. V2 uses fifteen warm and five cold runs per file. The largest of the 35 v2 cold times was 52.508 ms.

| File | Puzzles | V1 warm | V2 warm | V1 cold | V2 cold |
| --- | ---: | ---: | ---: | ---: | ---: |
| Official sample | 2 | 0.048 | 0.002 | 27.064 | 27.679 |
| Official edges | 8 | 57.320 | 0.279 | 93.446 | 27.690 |
| Official practice | 29 | 86.138 | 2.903 | 116.951 | 31.069 |
| Mostly impossible | 32 | 688.925 | 6.670 | 725.731 | 35.053 |
| Far positions | 5 | 136.183 | 2.082 | 153.955 | 30.248 |
| Mixed | 32 | 376.597 | 4.835 | 418.943 | 33.785 |
| Requires reversing A for optimality | 21 | 273.929 | 6.604 | 317.974 | 36.413 |

Stress files came from 600 candidate boards seeded with 742671. The four files have 90 slots with some overlap. Their generator kept components of up to 13,000 boards for independent analysis and selected distant or impossible positions.

For a separate single-core CPU comparison, three blocks repeatedly solved all 39 public puzzles, checking the bytes each time. The median process CPU per pack was **140.625 ms v1 and 3.203 ms v2**, a 43.9× speedup. Blocks contained six v1 or 200 v2 repetitions to reduce clock quantization. This excludes startup and reuses tables. Server timings and placement remain unknown.

## Transfer and eligibility

The entry repository contains only `main.py`, `LICENSE` and this report. The transfer branch adds `transcripts.tar.gz` for the coordinator. It contains a privacy-filtered copy of the real worker JSONL in event order with original timestamps. The source log is unchanged. Account and personal identifiers, local environment details, protected instructions and private reasoning are withheld. The transport has no invented opening prompt, parent conversation or run record.

The kit's `bundle` exited 1 and wrote no official bundle. It recognized an Orca handoff, lacked the initiating human message and parent session, flagged protected instruction visibility and found no attached instruction files. The redacted transport is ineligible as an official bundle. The cloud coordinator must assess whether an eligible source and full run record are available before any entry decision.

The loose-session `check` exited 1 with only `transcripts_run_record` failing. Fifteen checks passed, six were skipped and five require submission. Authorship and revision checks passed after direct code revisions. Local privacy scans covered entry files and transcript content. The kit reported that standalone gitleaks was unavailable. A fresh check of any assembled source bundle remains necessary.
