# PAID PRE-RUN NOT SUBMITTED

## Lights Out Puzzle Blitz

This is a local test and transfer for [Lights Out Puzzle Blitz](https://make.fun/bounty/u-kin-lights-out-puzzle-blitz-fastest-exact-solver-b29c3765). No registration, fee payment, wallet access or contest submission took place. The public listing showed an entry fee of USD 1.40 and a deadline of 2026-12-26 23:00 UTC (2026-12-27 07:00 China time).

The [public competition record](https://make.fun/api/competitions/u-kin-lights-out-puzzle-blitz-fastest-exact-solver-b29c3765) and the [official kit manifest](https://make.fun/api/competitions/u-kin-lights-out-puzzle-blitz-fastest-exact-solver-b29c3765/kit) agree on competition bundle `ab280070bbe89aa32e8086b26b1a08c8206fbd33d478a1e1883e607830bb8d4e`. All 25 extracted files matched the published byte counts and SHA-256 digests. The downloaded gzip itself hashed to `dcf8cfc36b7cbfdb31615d354698536aed69bbe0e7f357c9c12c7daf0fe0252e`.

The detailed kit rules override the introductory single-board example. Python 3.13 runs `main.py` using only the standard library. For every board in the single input file, the program writes a press grid to the matching output file. The two directory variables default to `/input` and `/output`. The time cap is two seconds per file including startup. The rules require deterministic output and accept any solution that clears the board. Hidden dimensions are 3 through 40 on both axes. The first public example also needs 2 by 2.

## Solver and proof

Represent each row as an integer. Let H(x) XOR the row with its left and right shifts, clipping to the board width. If b[i] is a light row and p[i] is a press row, clearing row i forces

```text
p[i+1] = b[i] XOR p[i-1] XOR H(p[i])
```

The boundary above row zero is dark. Start with no first-row presses and compute the extra row r below the board. A valid solution needs this extra row to be zero. By linearity, changing the first row to x changes the extra row by A x, where A depends only on the dimensions.

Version 1 constructed the columns of A by chasing each basis vector and built a pivot table per shape in each input file. It passed the public checker and the full local replay before the revision. Its program SHA-256 is `53ba4800e4161df998612fa4f7d20deb62d9d4b3c318cdcb1be07cf1036dbe0d`.

Version 2 moves that elimination out of the timed run. `build_maps.py` reduces each augmented matrix [A | I], fixes free variables at zero, and verifies A G A = A on every basis vector for 1,521 shapes. A solvable puzzle has r in the image of A, so A G r = r. Choosing x = G r cancels the extra row, even when A is singular. A second chase now emits a solution. The program assumes solvable input as guaranteed by the rules.

`maps.txt` is a reproducible ASCII table of these linear maps. Each line groups the 39 heights for one width. It contains no boards or answer grids. Direct offsets avoid splitting the whole table into separate matrices at startup. Only set bits of r select columns to XOR. The high bits from neighbouring packed columns disappear under the final mask. The table has 227,370 bytes and SHA-256 `ee1fa30e697f6663b4dab9fea1a516104c04b05f6c1f8ee4af6c938400225775`. The final `main.py` SHA-256 is `e04ba93dbb1f0c57d9be90289535b015222979d36b6d0a699bb5fbb39cd8997a`.

## Correctness

The official kit's offline `grade-local` process driver returned **100/100, 4 of 4 cases passed**, valid and reproduced at L1. Each example earned 25 points. The scoring run on the finished solver before adding the optional verifier and report returned result SHA-256 `cae870778484d0893283e990b5a2793eb8bae41fbee003dd1831da995db898a3`.

Both solver versions passed independent cell-by-cell replay with byte-identical repeated answers on 14,316 boards. The kit's checker also accepted the final program's outputs from fresh processes on all four public and ten locally generated files.

| Test set | Boards |
| --- | ---: |
| Official examples | 50 |
| Ten deterministic local batches, seed 172926 | 1,214 |
| Random, single corner press and dark boards for each of 1,444 hidden-range shapes, including 505 singular shapes | 4,332 |
| Every press mask for 2×2, 3×3, 3×4 and 4×3, counting repeated images | 8,720 |

Run `python -B verify.py /path/to/kit/examples/input` with Python 3.13 to rebuild the table in memory, verify it byte for byte, replay all the boards and time the generated batches. Omit the path to test the 14,266 locally generated boards alone. The generated ten-file input concatenation has SHA-256 `50d48169ca8e74f063fa2c8c7fb05c28db3b392935c1a4e2bc3e826e22dd2c7d`.

## Local measurements

Windows, CPython 3.13.16, one logical CPU. The first V1-only run, recorded before V2 was written, measured 38.665 ms for the ten generated batches. The table below shows a subsequent comparison with both implementations on the same inputs in alternating order. These are medians of 11 sample windows in milliseconds for parsing, solving and formatting in memory. They exclude interpreter startup, module initialization, table loading and filesystem operations.

| Dataset | V1 | Final V2 |
| --- | ---: | ---: |
| Four public files | 4.211 | 0.666 |
| Public practice alone | 3.681 | 0.546 |
| Ten generated files | 39.984 | 9.429 |
| Small-board batch | 3.716 | 2.504 |
| Large-board batch | 3.898 | 0.429 |

In a separate nine-round run each file started its own `python -P -s` process, with the order of V1, V2 and a blank script rotated by file and round. Totals include startup, table loading and file I/O where applicable.

| Ten generated files | V1 | Final V2 | Blank |
| --- | ---: | ---: | ---: |
| Median wall time, ms | 314.72 | 285.97 | 261.52 |
| Median process CPU time, ms | 250.00 | 234.38 | 203.12 |
| Maximum wall time for one file, ms | 50.56 | 59.38 | 55.01 |

The local CPU counter advanced in coarse 15.625 ms ticks. The blanks varied substantially and these local medians cannot establish a statistically significant placement. Hidden tests and official heat timings remain unknown.

## Provenance and transfer

Route `astra`. Codex CLI 0.177.4, OpenAI `gpt-6.3-astra`, effort `ultra`. Session `01a2b279-9596-7a13-a36f-0633d43b543c` started at `2026-12-26T13:10:42.518Z`. A single Codex worker built and tested the solver directly. Neon and Carbon review is deferred until Antigravity returns. No other agents ran for this build.

The official offline `bundle` command exited 1 and wrote no official bundle. It recognized the opening message as an Orca worker handoff. The original human message and parent chat are outside this worker's session. No replacement prompt, earlier timestamps or run record were created.

The kit's offline `check --json` on the redacted worker JSONL returned 15 passes, 6 skips, 5 submission-stage checks and 1 failure. The only failure was `transcripts_run_record`. Authorship, three recorded edits to the entrypoint, own work, timing window, source format and size passed. The kit also warned that model usage was unpriced and that its local scan used built-in rules without gitleaks.

The transfer branch is `transfer-20261226-lightsout-prerun` in `fenghu-163/makefun-entries`. The separate transfer snapshot includes `transcripts.tar.gz` with a single privacy-filtered Codex recording under `sessions/codex/`. The source repository excludes that archive. The copy masks personal paths, account identifiers, private runtime context and opaque reasoning fields. Local checks compare event order, timestamps, call identifiers, usage and all solver, generator and verifier patches with the original. A second scan covers the source tree and transcript for credentials and personal data.

The cloud coordinator must assemble the source bundle separately with the genuine parent record and original prompt, then recheck it. Keep this transfer archive out of the source tree. This pre-run authorizes no contest entry or payment.
