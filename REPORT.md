# PAID PRE-RUN NOT SUBMITTED

## Game of Life Sprint

Local evaluation for [Game of Life Sprint](https://make.fun/bounty/u-zbgdsb-game-of-life-sprint-fastest-sparse-and-dense-0965d356). No registration, payment, wallet access or contest submission took place. The listed fee is 0.40 USDC. The deadline is 2026-12-28 05:00 UTC, 13:00 in China.

The [public record](https://make.fun/api/competitions/u-zbgdsb-game-of-life-sprint-fastest-sparse-and-dense-0965d356) and [kit manifest](https://make.fun/api/competitions/u-zbgdsb-game-of-life-sprint-fastest-sparse-and-dense-0965d356/kit) identify bundle `c60d5427caa8b813cf55fa0de973504d3a85a76810f65f6a40ed2047dffff4ed`. The downloaded gzip has SHA-256 `9e474efa7dabcf3e3a80f394994f5aa71b8274616be5d003b11109120275f5ac`. The enclosed manifest matched the API, and all 15 listed files matched their published SHA-256 digests.

Python 3.13 runs `python3 -P -s main.py`, standard library only, on one CPU with 1,024 MB of memory. The source limit is 1 MiB. Each case has a 1.5-second wall time limit including startup and I/O. Input and output directories default to `/input` and `/output`. The program reads one `<id>.in` and writes a deterministic line of two decimal integers to `<id>.out`. All hidden tests must pass. The ranking compares repeated CPU times after accounting for the do-nothing control. Qualification and placement are unknown.

## What changed

V1 used a dictionary of neighbour counts for sparse boards and one integer for dense ones. Dense output enumerated each live bit. Its main.py SHA-256 was `ee99b2b3b6a6bb5d48348c37a25418fd2d5b118f38f69e84e06a3bbd4dad3ab0`. The initial V1-only measurement preceded the V2 implementation and took 661.812 ms in aggregate over ten generated cases, summing three-sample medians. The official offline V1 grade was 100/100, 2/2, reproduced.

V2 makes the following changes.

* Sparse boards advance in batches of at most 32 steps. A cell depends only on the preceding generation within one square of it. In n steps two sets separated by a row or column gap greater than 2n cannot influence the same cell. Recursively split at such gaps, expand each rectangle by n on every side, evolve it as a compact board and join the results. Repeated small rectangles share exact results keyed by state, dimensions and step count. For a torus, copy an n-cell halo first, including the corners, then discard everything outside the original board. Only boards at least 64 cells along each side enter this path.
* For dense boards, a zero separator between rows prevents horizontal shifts from crossing over. The centre row supplies a pair, the rows above and below supply triples. Each contributes its parity bit and its two's bit. Add the parities and take their carry as a fourth two's bit. Exactly one of these four bits must be set. Odd parity then gives three neighbours and even parity gives two, which requires a live centre. Wraps supply the missing edge bits explicitly.
* For long runs the solver checks for equal full states every 32 steps. An exact repeat permits dropping whole periods. The final row and column sums use bit counts with binary column masks. The output adds one to each coordinate, weights the row by 1,000,003 and reduces modulo 2^64.
* On a three-row torus the inclusive 3×3 count is the sum of three column populations. Sum 3 fills the middle column, sum 4 preserves it, and every other sum clears it. A partial column can only survive unchanged or become uniform. Once all columns are uniform, each step needs just one bit per column.

## Local test design

Use `python3.13 -P -s verify.py` in the source directory. The verifier uses fixed random seeds 72163, 72164 and 72165. It checks both boundary rules on every 3×3 state at one and four generations, 500 random boards and 78 additional boundary cases. The cell-by-cell oracle counts eight individual neighbours, independent of V2. The extra cases cover both sides of the 32-step batch boundary, wraparound corners, narrow boards and uniform columns.

Ten larger generated cases exercise the shapes described in the public rules. These are local approximations. The sealed hidden tests were never available. Concatenated input SHA-256 is `bafccdf8991b5e75afd9478ab6fcd9545d5f0bd0a6240b6d6afb724cfd33a110`.

## Measurements

The local host ran Windows and CPython 3.13.16 on one logical CPU. Each version passed the same 2,626 oracle cases. Both versions also agreed on all ten larger simulations and all repeats. V2 main.py SHA-256 is `939c10252d96aecb125dc56c881faeca41b7530c3f505e50fc3197f4d7a754df`. The local clean source commit is `418984a9338689f64f93752d1ae0a12ef27a5adf`.

For a further check, the final verifier independently computes all ten expected answers before timing. Dense reference grids use one hexadecimal digit per cell, where the sum of a 3×3 window cannot overflow into the next digit. Sparse reference grids use individual neighbour counts. Both implementations passed this additional comparison with the same solver hashes. The repeated three-sample aggregate was 693.207 ms for V1 and 230.148 ms for V2.

The official offline `grade-local --driver process` run on the final source commit was valid and reproduced, scoring 100/100 across both public examples. Result SHA-256 was `74b43a435d21012bf928c0e945fecebd7e7a7d6cec0e8de8190e0ae7aae65150`. The local process driver and Node 24.19.0 differ from the hosted grader's container and Node 26.13.1.

The following in-process figures are elapsed milliseconds for parsing, simulation, checksum and formatting. They exclude Python startup, imports and filesystem I/O. Three samples per case alternated which version ran first. Aggregate values sum the per-case medians before rounding.

| Local case | Rows × columns | Steps | Wrap | V1 ms | V2 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Soup | 381 × 509 | 1,010 | 0 | 67.735 | 66.523 |
| Soup | 299 × 363 | 1,347 | 1 | 74.211 | 63.922 |
| Soup | 897 × 901 | 17 | 0 | 37.106 | 9.797 |
| Soup | 51 × 67 | 18,005 | 1 | 48.455 | 0.685 |
| Soup | 173 × 211 | 4,043 | 0 | 50.899 | 33.701 |
| Band | 3 × 4,897 | 6,405 | 1 | 57.254 | 20.913 |
| Mixed patterns | 2,800 × 2,400 | 209 | 0 | 62.153 | 6.578 |
| Moving ships | 2,000 × 2,400 | 435 | 1 | 67.947 | 4.534 |
| Glider gun | 1,000 × 1,000 | 537 | 0 | 48.998 | 6.757 |
| Acorn | 1,600 × 1,500 | 700 | 0 | 169.707 | 13.160 |
| Total | | | | 684.464 | 226.569 |

The second benchmark launched a fresh process per file with `-P -s`, a separate working directory, actual file I/O and a blank Python file as a control. Each version ran the ten-case suite five times. Every answer file was byte-checked against the V1 baseline. CPU time was measured in coarse 15.625 ms increments. Host load and interpreter startup contribute substantial noise.

| Five-round cold run | V1 | V2 | Blank |
| --- | ---: | ---: | ---: |
| Median wall time over ten files, ms | 1,147.533 | 686.109 | 429.991 |
| Median CPU time over ten files, ms | 953.125 | 531.250 | 218.750 |
| Slowest single process wall time, ms | 248.149 | 166.809 | 62.407 |

The speedup varies with the board. A repeat on the 51-row soup made it especially fast. Other seeds can take longer. These measurements do not establish a 95% confidence lead on official grader hardware.

## Provenance

Route `astra`. One Codex CLI 0.177.4 worker, OpenAI `gpt-6.3-astra`, effort `ultra`. Session `01a2b2c2-f35d-7b32-9499-87527500f3c1` started at `2026-12-26T14:30:50.639Z`. No subagents or other model channels were used. Independent review is deferred until Antigravity returns or a separate blind Astra review can take place.

The designated transfer branch is `transfer-20261226-gameoflife-prerun`. Only `main.py`, `LICENSE` and `verify.py` belong to the source repository. Keep this report and the worker transcript archive separate from it.

## Evidence and limits

Available memory immediately before packaging was 1,554 MiB. The transfer-only archive `transcripts.tar.gz` has SHA-256 `9862f4749fccc346d09e85ae88a82feb1dbdc92f32075f31647f51d79692ecda`. It holds one privacy-filtered snapshot of this actual worker log, 975 events through 2026-12-26T15:45:02.090Z. The export checks event order, timestamps, call identifiers, usage, worker prompt and file edits against the original. It masks personal paths and identifiers, unrelated workspace inventory, private runtime instructions and reasoning metadata. A second local scan of the source and exported transcript found no credential matches. Gitleaks was unavailable.

The kit's official offline `bundle` command exited 1. It refused the masked system setup and lacked the instruction files. It produced no official submission bundle. This dispatch began with a worker handoff. It does not contain the top-level human request or the parent chat, and no substitute prompt, run record or timestamp was created. The worker archive by itself is insufficient to submit.

The final offline `check --json` exited 1 with 15 passes, 6 skips, 5 submission-stage checks and one failure, `transcripts_run_record`. Source size, license, timing window, recorded worker session, two revisions contributing to main.py, authorship and own work passed. The first check had only matched 73 of 342 counted lines. After adding and running the independent large-case verifier, the final check matched 126 of 392 lines (32.1%, 45 in main.py), above the 30% threshold. The CLI also warned about unpriced model usage and the absence of gitleaks.

Any later entry needs a legitimate, shareable complete run record including the initiating conversation and required setup. If that cannot be supplied, a fresh eligible build may be necessary. The paid pre-run grants no authority to register, pay or submit.
