## Construction evidence, 2026-12-27 CST

Local only. No registration, payment, submission, wallet operations or official packaging. The handoff tree contains evidence and is unsuitable as an entry. The pre-run report follows below. The plan commit is c6f1af5529115fcbfb4a7b7ea0f7c6cadae9d80e, parent f8cfadd. See PLAN.md for the exact acceptance gates. Deadline 2026-12-28 13:00 Beijing time. Funding that evening would arrive too late.

I checked competition.yaml and RULES.txt directly. One standard-library Python process per case, one input, matching output filename, B3/S23, modulo 2^64, 1500 ms including startup, 1024 MB, deterministic bytes. The local kit manifest identifies c60d5427caa8b813cf55fa0de973504d3a85a76810f65f6a40ed2047dffff4ed. Windows CPython 3.13.16 and Node 24.19.0 process driver differ from the official isolated runtime. These measurements establish neither hidden performance nor official confidence.

### Correctness

The independent V2, A, B, C and AB files and diffs are in evidence/build. Each passed 2548 small, 78 boundary and 10 large checked_reference tests (LIFE_REPS=3), concatenated input SHA256 bafccdf8991b5e75afd9478ab6fcd9545d5f0bd0a6240b6d6afb724cfd33a110. Each also passed 62802 extra checks including all 4096 3x4 boards at generations 0 through 5 under both boundaries. The coordinate oracle checks exact packed states for small boards including separators, high bits, band recovery and cycle remainders. Large threshold and split tests compare output bytes. All five passed 33 held-out inputs with seeds 72168 and 72169, nearby sizes and rotated translated patterns. No tuning followed.

### Screening

A simplifies the high-bit predicate. B shares the band mask. C extends the torus by a row. AB combines only the two predicate simplifications. Six alternating pairs per affected case gave A a 5.20% paired wall gain on soup381, B 10.78% on soup3, C 5.24% on soup299. C also lost 2.91% on soup381. Raw samples include all slow runs. Warm blocks used logical CPU 0, one full warmup per program, then eight alternating pairs of eight full suites. CPU and wall are milliseconds per suite. The machine showed substantial scheduling noise. Later held and cold measurements use logical CPU 6 to avoid contention, always one core at a time.


|Change|V2 CPU|Trial CPU|V2 wall|Trial wall|Paired gain|Wins|
|---|---:|---:|---:|---:|---:|---:|
|A|233.398|228.516|256.116|247.676|3.017%|7/8|
|B|245.117|245.117|334.285|389.171|2.157%|4/8|
|C|248.047|245.117|282.569|290.596|3.810%|5/8|
|AB|253.906|248.047|265.895|270.204|1.935%|5/8|

Only A cleared both 7 wins and 2% median gain. Reject B, C and AB. On the held suite A won 6/6 wall comparisons, median gain 2.424%, including one very noisy pair. No priority group median regressed over 5%.

### Cold decision

**Keep V2 at 418984a9338689f64f93752d1ae0a12ef27a5adf.** The first original-suite heat tied at 255208 us after eight rounds and A lost the five-round comparison by 5208 us. A tie fails the requirement for a gain in both eight-round heats even if the reverse-order retest improves. Reverse heat gained 2.604 ms. Average eight-round saving 1.302 ms is below 15.625 ms and five-round savings average zero. All 84 route checks passed per solver. No extra mechanisms retained. A is available for blind review only. Root main.py SHA256 939c10252d96aecb125dc56c881faeca41b7530c3f505e50fc3197f4d7a754df.

Below, 0 is V2, 1 is A, 2 is empty. CPU arrays in ms start with warmup, followed by eight timed suites. Qualification is the mean of two separate total walls in ms. Peak is working set bytes. Worst records are round, case, index, wall ms, CPU ms, bytes. Subtract the empty median from suite totals before trimming one high and low. Ratio uses raw CPU and wall adjusted by empty startup overhead. CPU resolution 15.625 ms. Each file ran in a fresh process, with stdin closed, independent expected bytes and a fresh output directory. orig1 reverses the schedule. held0 uses all 33 cases.

```
coldorig0.json
0 qual 603.29205 peak 26292224 worst [-1, 'soup381', 0, 113.9004, 93.75, 13615104] cpu [500.0, 453.125, 484.375, 453.125, 468.75, 500.0, 468.75, 468.75, 453.125]
1 qual 541.4918 peak 26316800 worst [5, 'soup299', 1, 135.6318, 109.375, 13680640] cpu [484.375, 453.125, 437.5, 500.0, 468.75, 531.25, 468.75, 468.75, 437.5]
2 qual 0 peak 11374592 worst [4, 'soup51', 2, 49.6746, 15.625, 11329536] cpu [187.5, 203.125, 203.125, 218.75, 203.125, 234.375, 218.75, 171.875, 218.75]
5 net us [265625, 270833] diff ms -5.208333333333314 wall/cpu [1.0585968551724139, 0.9994973866666665] wall median [537.3074, 525.5337]
8 net us [255208, 255208] diff ms 0.0 wall/cpu [1.0641252413793105, 1.0328136533333332] wall median [535.81735, 527.40775]
coldorig1.json
0 qual 529.5299500000001 peak 26288128 worst [2, 'soup299', 0, 117.3155, 78.125, 13602816] cpu [453.125, 500.0, 484.375, 437.5, 453.125, 453.125, 421.875, 500.0, 453.125]
1 qual 530.0747 peak 26296320 worst [2, 'soup299', 1, 112.2412, 78.125, 13582336] cpu [437.5, 484.375, 421.875, 484.375, 468.75, 421.875, 531.25, 453.125, 453.125]
2 qual 0 peak 11382784 worst [4, 'soup897', 2, 51.215, 15.625, 11321344] cpu [203.125, 203.125, 187.5, 218.75, 187.5, 187.5, 203.125, 218.75, 203.125]
5 net us [276042, 270833] diff ms 5.208333333333371 wall/cpu [0.9774813714285714, 1.004454812903226] wall median [534.3659, 522.6662]
8 net us [260417, 257812] diff ms 2.6041666666666856 wall/cpu [1.035072433497537, 1.0612585098039216] wall median [542.6605999999999, 554.95]
coldheld0.json
0 qual 1824.5499 peak 26296320 worst [8, '72169soup299', 0, 133.5854, 93.75, 13574144] cpu [1609.375, 1703.125, 1687.5, 1703.125, 1781.25, 1718.75, 1671.875, 1656.25, 1750.0]
1 qual 1846.0785500000002 peak 26320896 worst [5, '72168soup173', 1, 124.0259, 46.875, 13443072] cpu [1546.875, 1625.0, 1593.75, 1578.125, 1562.5, 1640.625, 1671.875, 1515.625, 1593.75]
2 qual 0 peak 11370496 worst [4, '72168soup3', 2, 82.7199, 15.625, 11321344] cpu [609.375, 671.875, 640.625, 687.5, 671.875, 703.125, 703.125, 640.625, 593.75]
5 net us [1036458, 927083] diff ms 109.37499999999989 wall/cpu [1.0296301211009173, 0.9774367683168318] wall median [1996.2931, 1811.159]
8 net us [1033854, 927083] diff ms 106.77083333333337 wall/cpu [1.0293663983537682, 0.9848754750533877] wall median [1964.84055, 1827.55565]
```

### Local grades and provenance

All 15 kit files matched SHA256 and size. Both clean commits scored 100/100, 2/2, valid, passed, reproduced, no timeout. Public examples also passed under original and opaque names. V2 result_sha256 74b43a435d21012bf928c0e945fecebd7e7a7d6cec0e8de8190e0ae7aae65150. A local commit a848ed3759b77f7ecfebc288e9125a6c9f8abf3a, result_sha256 838f118e69dfa5995c0789c261a49ddffe6c25ced3882d3bf8ae95de98d167d5. The local entry has only LICENSE, main.py and verify.py. No prize eligibility established.

Initial available RAM 3642 MiB. Minimum recorded phase reading 2605 MiB. Export 2925 MiB. Remaining phase readings in evidence/build/ram.txt (MiB). Single-core serial runs. Windows checkout CRLF was normalized back to the original Git bytes before testing. Reproduction commands from the local construction directory, using python3.13 for each script, project scratch for TMP and TEMP, and the pre-run bin on PATH:

```
make.py
-P -s verify.py V.py A.py B.py C.py AB.py
check.py
hold.py
warm.py
series.py
heldbench.py A
grade.py
cold.py orig
cold.py held
cold.py orig reverse
routes.py
```

Warm screening and series used affinity mask 1 before changing warm.py to mask 64 for later tests. The local base and entry directories used for timing were separate clean clones containing V2 and A respectively. Scripts and samples are external to the solver. Blind reviewers should receive only evidence/blind. No self-review performed.

The unedited Orca JSON view (session a65ff8d3-6433-460b-b5f2-4b96480ee6e5, source transcript, limited true, SHA256 23381b7023e81b2c89b7d92df22bb7bb04e0d89abcad74e875321ff862f3247a) was captured before completion. It is partial and cannot establish full provenance. Inherited transcripts.tar.gz is untouched. Missing run record, original Martin prompt and parent chain remain unresolved. Only the main chat may resolve these and handle an official bundle with real prompt origin other and verbatim source. No official bundle created here.

---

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
