# Knight construction results, 2026-12-27 CST

Keep the 7,042-byte LF baseline A at the branch tip. SHA-256 7215325381b8ff7f1a3f7437601f2b85a1a93a7cff2e37be99a9a0fcc51bde8d matches ebf5a0e1. Candidate C won 4 of 8 cold batches, tied one and lost three. The plan required 7 wins. Windows CPU quantization and run variability prevent a reliable cold speed claim. No official confidence test or hidden score is implied.

Verified kit competition.yaml and reference manifest for u-kiencx-knight-moves-blitz-fastest-exact-python-c72472e8. Deadline 2026-12-28 12:00 CST. No registration, payment, wallet access or submission. This handoff repository includes evidence and is unsuitable as an entry.

## Experiments

Each change was committed separately. B (3e8b384) probes both endpoints on large boards before counting. C (c169bb4) also avoids the repeated queue label read. D (fa97788) tries four pruning rounds. Paired median CPU savings per 12-file suite were 2.2321, 0.5580 and -0.5580 ms respectively, with 5/7, 6/7 and 2/7 strict wins. Open boards slowed 0.99% in step one. Step two improved junction and tree wall medians 4.12% and 3.80%. Reverted D to C, then C to A after the cold gate. The initial core 0 screening saw competing affinity and tree outliers, so warm1 is diagnostic only. Used clean1, warm2, warm3 and a fresh final comparison on logical CPU 24. Other workers were active on the host. The two cold blocks were close in time with baseline revalidation between them.

Warm A vs C CPU medians were 59.7098 vs 57.4777 ms. Median paired saving 2.7902 ms (4.67% of A median), 5 wins and one tie. Seven alternating pairs of 28 suites per batch, each over one CPU second. Wall samples use one warmup plus 21 measurements with exact output checks outside timing. P90 is the 19th sorted measurement.

Cold ten-file pilot net CPU A/C was 104.1667/78.1250 ms for five rounds and 101.5625/70.3125 ms over all eight. The eight subsequent batches had median net CPU 62.5000/67.7083 ms. Median paired savings in the two blocks were 7.8125 and 5.2083 ms. Mean two-run qualifying walls across batches were 341.6625/333.5760 ms. Pilot excluded. Each process starts fresh with closed stdin, separate cwd, random name and empty output directory. Exact bytes, exit status, no console output and 2 s limit checked. One warmup then five rounds, alternating order. Subtract the median control suite CPU and trim one extreme from each end. Child CPU has 15.625 ms ticks.

## Correctness and provenance

All four versions passed 100/100 (34+33+33), valid, 3/3 and L1 reproduced on the official process driver. Commit-to-source checks in grades.py include the regraded rollback f8d69d16. Local Windows CPython 3.13.16 and Node 24.19.0 differ from the server image 3.13.17 and Node 26.13.1. Each version passed 21,620 standard checks and 68,300 forced calls over 13,660 boards (6,396 unreachable), plus 256 targeted boards with normal dispatch and both direct pruning modes. Sets overlap. Independent reverse geometric BFS checked all 444 original file boards and generated references. Target traces for C hit isolated early return 22 times and both-neighbours-labelled continue 29 times. T=1 and 50 including 500,000 cells ran twice. Seeds and generators are in evidence/build. The local test scripts expect the original sibling kit workspace and version snapshots. The blind folder is standalone data with A and C relabelled A and B. Give only that folder to the independent reviewer.

Initial free RAM 3336 MiB, logged minimum 2633 MiB, pilot 2869 MiB and evidence copy 3063 MiB. See ram.log for checks. No official packaging. Old thinking_reproduces, thinking_revised and transcripts_run_record failures remain unresolved. Original prompt source and full native parent sessions still need verification by the main chat. No fabricated run records or edits to transcripts. The inherited archive is incomplete. build-orca.json is unmodified stdout of orca agent read for session 3bfa1c28-81e1-4fc5-8184-0490283bde3d with limit 100 and JSON output, an in-progress view only. See PLAN.md section 6 before considering payment. Original pre-run report remains in the parent history.

## Cold batches in ms

| Batch | Null CPU | A net | A wall pair mean | A max file | C net | C wall pair mean | C max file |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | 203.1250 | 93.7500 | 405.6521 | 77.3063 | 72.9167 | 336.3428 | 54.6999 |
| 2 | 203.1250 | 78.1250 | 321.2676 | 53.5614 | 78.1250 | 331.2179 | 76.3817 |
| 3 | 218.7500 | 57.2917 | 339.3866 | 66.5839 | 41.6667 | 336.2928 | 54.4748 |
| 4 | 218.7500 | 41.6667 | 318.2998 | 51.4181 | 67.7083 | 351.3833 | 58.1608 |
| 5 | 218.7500 | 67.7083 | 342.5322 | 65.9039 | 46.8750 | 334.4025 | 65.4604 |
| 6 | 203.1250 | 83.3333 | 313.9494 | 54.4560 | 26.0417 | 314.1629 | 49.8594 |
| 7 | 171.8750 | 52.0833 | 313.7464 | 49.1135 | 88.5417 | 346.0164 | 53.0516 |
| 8 | 203.1250 | 57.2917 | 378.4660 | 66.7473 | 67.7083 | 318.7895 | 67.7478 |

## Warm file wall times in ms

| File | A median | A P90 | C median | C P90 |
|---|---:|---:|---:|---:|
| blocked | 2.9597 | 3.0033 | 2.9607 | 3.0143 |
| ex1-brief | 0.0054 | 0.0055 | 0.0054 | 0.0056 |
| ex2-edges | 0.2888 | 0.3147 | 0.2757 | 0.2797 |
| junction | 7.2949 | 7.4032 | 7.1157 | 7.2619 |
| long | 6.8988 | 6.9629 | 6.8874 | 6.9331 |
| max | 5.3390 | 5.3780 | 5.2162 | 5.2606 |
| open | 3.1248 | 3.1722 | 3.1398 | 3.1905 |
| p1-practice | 2.1558 | 2.2443 | 1.9590 | 2.0342 |
| sparse | 2.3530 | 2.4949 | 2.1919 | 2.3013 |
| thin | 0.9384 | 0.9622 | 0.9449 | 0.9497 |
| tree | 19.0739 | 19.3418 | 18.9922 | 19.2926 |
| unreachable | 2.9913 | 3.0562 | 1.7618 | 1.8646 |

## Maximum cold wall time by file in ms

| File | A | C |
|---|---:|---:|
| p1-practice | 61.7977 | 65.4604 |
| blocked | 53.6836 | 58.1608 |
| long | 60.7018 | 60.6643 |
| tree | 66.7473 | 76.3817 |
| open | 53.1717 | 53.5849 |
| thin | 50.5928 | 49.5582 |
| unreachable | 52.0601 | 53.6743 |
| density | 50.9368 | 54.6999 |
| mixed | 77.3063 | 50.1748 |
| short | 51.2327 | 56.3321 |
