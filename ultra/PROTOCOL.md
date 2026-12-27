# Life Sprint local selection · 2026-12-27

Frozen B is blind/B.py at 350846ab66a831bbb97955237bd89ae42430d415, Git blob 59fb5bd79ef7aaadf4316000368cc0e39449d418. Leave it unchanged. The two official examples test correctness only. No hidden files are in the dev kit. A perfect public score cannot establish a speed ceiling.

## Blind self-review prompt

> Act as an independent third-party maintainer reviewing nameless Python sources. Assume the author wants to win and is liable to overfit. Ignore ownership, sunk effort, publication order and speed claims. Veto incorrect boundaries, unchecked shortcuts, case IDs, answer tables and speculative skips. Look for patch bloat. Charge each branch, line, dependency, memory increase and duplicate loop against a measured benefit. Could one invariant or a clean rewrite remove the new machinery? Require a precise failure condition for every reuse of old state. Separate public correctness from hidden speed. Favor the simpler incumbent whenever a faster result is unresolved. Report regressions and what you could not verify.

This is a self-review with identities withheld for the measurements. The same author can recognize the code. No claim of an independent human or model reviewer.

## Design and selection

- P replaces the dense bit-plane kernel. M replaces the three-row algorithm with guarded reuse of a stable region. R uses both handwritten replacements. Each route is independent of the numerical dimensions of particular tests. No solver carries the old implementation as a second engine.
- Verify the kit against its manifest and the pinned digests. Use fresh process grading with byte-for-byte regrade on both official inputs for each program. Check separate full boards and the frozen 43 locally generated workloads (10 original, 33 held, 37 distinct), retaining duplicates. Every timed call must match its reference.
- One logical CPU. Wait below 1536 MiB available before heavy work. Fresh Python 3.13 -P -s per case, two qualification rounds, one untimed round, five timed and three additional timed rounds. Reverse order for a second block. Include an empty program in the timed rounds. For each block compare the sums of case CPU per round, subtract the median null total, trim one high and one low. Report first five and all eight. Average the two blocks equally. Record wall time, peak working set and CPU cycles independently.
- Preserve B unless a challenger passes every check and has lower net CPU in both eight-round blocks and on average at five rounds, with a positive lower bound at eight rounds using the inherited local Yuen estimate in each block. Report original, held, distinct and the local public score separately. Inspect all timing outliers. No best-of rerunning or speed claims for hidden cases. A win qualifies a solver for transfer review only. Do not touch paid entries, transcripts or frozen branches.
