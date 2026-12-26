# Exact TSP Tour Blitz | Build decision, 2026-12-27 UTC+8

Keep V2 unchanged. Clean source 45df0aaee784ab8542f81ceca970091e01ba1212, 16,571 bytes total for LICENSE, main.py and verify.py. This transfer branch includes evidence and is unsuitable for submission. PLAN a9c4504, prior handoff 4ad7a61c. See the previous REPORT.md in the parent commit.

Official local competition.yaml checked directly, SHA-256 c81afc9a2fbfa483cc7579fd5700c79b217f2ce981da3a4f08891350d98ab9cf. All 15 kit files match the saved manifest by size and SHA-256. Slug u-bryanphan-exact-tsp-tour-blitz-fastest-shortest-f734cedb, 0.95 USDC, deadline 2026-12-28 13:00 China time. Waiting until Dec 28 evening would miss it.

## Single-factor trials

Windows Python 3.13.16, one logical CPU, sequential processes. Warm paired suite 26842, 95 graphs in ten files, two warmups then seven alternating pairs of 165 passes. Median CPU and wall ms per suite. Decision uses paired CPU ratios, minimum 3% gain and five wins.

|Trial|V2 CPU|Trial CPU|V2 wall|Trial wall|Median paired gain|Wins|
|---|---:|---:|---:|---:|---:|---:|
|A independent endpoint iterators|10.03788|10.03788|10.16091|10.02310|0%|3|
|B Prim remaining mask|11.26894|10.70076|11.23064|11.06017|0.83%|4|
|C halfway for 5 and 6 cities|10.22727|10.03788|10.19469|10.04163|0.93%|6|

All reverted by retaining the original tree. B's ratio of medians looks favorable but its paired median and win count both fail. No combination, N=7, D or cold CPU playoff. See evidence/build/warm.txt for each ratio and separate practice, random, heavy, plane and cluster timings. Short CPU samples have substantial quantization.

## Cold screen

Two fresh-process passes, order rotated by file and round, 51 files per pass including one mixed batch. Means below in ms, wall / gross kernel plus user CPU per ten files. Windows GetProcessTimes resolution 15.625 ms. Blank script included. No inference of official speed or ranking.

|Version|26842|26843 holdout|Worst single wall ms|
|---|---:|---:|---:|
|V2|316.6112 / 250|305.0354 / 273.4375|147.5650|
|A|313.1098 / 257.8125|338.3369 / 281.25|129.1349|
|B|314.5752 / 265.625|334.8911 / 273.4375|147.2041|
|C|333.0754 / 250|318.3103 / 265.625|129.6188|
|Blank|271.2743 / 226.5625|311.8684 / 187.5|53.1232|

No overrun or warning, peak 7.77% of applicable cap. All trials were screened cold together before warm measurement. Holdout was included in correctness and cold screening, excluded from warm selection. No warm winner qualified for the separate three-group trimmed comparison. Raw cold.csv columns are round, file, version, wall ms, CPU ms, cap ms. Underscore indicates blank.

## Correctness and evidence

All four versions and a fresh final V2 clone passed offline grade-local valid=true, score=100, passed=1, tests_passed=tests_total=2. Brief 80,16. Practice 1304292,2137056,28,27,836630,355570,1819388,1561249. Regression counts 1780 exhaustive, 936 permutations, 221 forward, 1157 relabeled. Independent locked verify.py forward on 434 graphs in 50 files, brute through N=8, including 109 original, 95 holdout, 34 split, 16 boundary, 36 forced and 144 additional graphs. All matched. Of the additional graphs, 38 defeated upper from every start. Each solver also passed mixed permutations and legal +1 transformations in memory. Two file runs checked unique filenames, unchanged input and exact output bytes. Final clone repeated all 50 original files in memory.

Each trial and baseline hit the forced fallback once on each of 36 inputs and agreed with V1 and forward. Natural plane returned 377666 with one fallback per solver. V2, A and B had identical ordered traces of 14969 visits across the original synthetic suite, practice and four locked tail graphs. Debug B checked crossing choices, single new bit and independent Prim totals. No diagnostic edits shipped.

evidence/build contains raw grade outputs and error streams, source diffs, hashes, oracle inputs/answers, timing rows and scripts. Scripts ran from the build root alongside the prior workspace, with clean local clones V/A/B/C/Final. See prep.txt for solver hashes. Only evidence/blind should be supplied to the independent reviewer. Three anonymous pairs include the rejected trials for comparison. No review performed here.

Available MiB at start 3257, preparation 3241/3263/3207/3184, oracle 3090, check 3119, cold 2955, warm 3142/3127/3154, blind 3142, final 3133/3128, fallback replay 2998, session export 2847. No memory gate triggered.

## Handoff limits

evidence/build/orca.json is unchanged stdout of orca agent read orca_session_id:caa0a18d-679e-40ba-b2e4-52ec7fffa66a --limit 100 --json, limited=true, 5590 bytes, SHA-256 07c5b6a1bc2c5ea5e0ea87ba7ea9ba850fca705cb1ce7b1f9488abf867780f25. Partial Orca view only, excluding later report and push. Prior transcripts.tar.gz remains untouched and incomplete. Missing manifest.run, original human prompt and full session provenance still block submission. Main chat must verify native session chain and use the official bundle workflow with truthful origin other and Martin's exact original words. No manual packaging, registration, payment, wallet action or submission occurred.
