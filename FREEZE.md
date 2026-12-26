# Knight KEEP A | 2026-12-27 CST

Verification only. CONFIRM B skips Knight. No entry approval.

Remote transfer-20261227-knight-blind matched 999d50339e99e78b7eba66bef60054e7213a6f1d.
main.py and evidence/blind/A.py both match Git blob 87a6be336f3a676351687c14c1b0e50f3032aec8.
SHA-256 digests

    7215325381b8ff7f1a3f7437601f2b85a1a93a7cff2e37be99a9a0fcc51bde8d  main.py
    e5bf2b3f5f087f97193ed3b0158f04b680a52965cd25e79d0c92d71abfd75866  evidence/review/oracle.py
    86907dc75702eab63565620668c6f61afa56e97712295167f639e2afe167092c  evidence/blind/locked.json

Python 3.13, CPU 26. Ran the pinned oracle per BLIND.md. File hashes, per-board groups, forced counts and historical replay matched evidence/review/oracle.json. A passed 807/807 corpus, 9216/9216 exhaustive, 1400/1400 boundary and reverse, 8828/8828 additional forced calls, 21580/21580 pinned checks and 68100/68100 forced calls over 13620 boards.

Two fresh A passes using measure.run_file on all 23 inputs passed 46/46 byte comparisons. Maximum elapsed 52.1078 ms. Available RAM in MiB was 2338 initially, minimum sampled 1762 during oracle and 1678 during file passes. No new benchmark or official grading.
