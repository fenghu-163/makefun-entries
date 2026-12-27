# Game of Life Sprint · source review

Apply the maintainer prompt from [PROTOCOL.md](PROTOCOL.md) before seeing fresh timings. The same person wrote the new functions and this review. Anonymization applies to timing labels, so readers should treat this as a self-review.

## Can the bit kernel be simplified?

The integer stores rows in increasing order, separated by a clear bit. Outside a torus, ordinary shifts preserve the zero boundary at the real cells. On a torus, reserve row zero and start the real rectangle at row one. Before a step, copy row h to row zero and row one to row h+1. The first-column bit pattern includes both copies. Applying horizontal wrap to this padded rectangle therefore gives the four corner neighbours as well. The final mask erases the copies and separator bits before every cycle lookup. Convert back exactly once on a normal or cycle exit.

A triple's low and high bits count the horizontal cells. The centre row contributes only the side pair. The sum of the three low bits gives parity and a carry. The neighbour count is two or three precisely when just one of the four high contributions is set. Group the four into two pairs. If one pair is nonempty and total parity is odd, exactly one contribution is set. A birth requires odd low parity. An existing cell accepts either parity. This keeps a single kernel and removes four separate wrapped-plane repairs.

## When can reuse fail?

For a three-row torus, every cell of a column sees the same inclusive sum over three columns. Sums of three fill the centre column, four preserve it, all others clear it. From zero to nine, only three and four have both low bits opposite bit two. A uniform column stays uniform. Each partial column keeps its initial pattern until it becomes uniform.

After an exact step the cache requires unchanged partial membership and unchanged low bits on all neighbours of those columns. For every remaining partial the previous argument fixes its two-bit count and initial rows. Its nonpartial neighbours have height zero or three, which the low bit distinguishes. Thus the entire cached region has just stayed unchanged for one transition. Consider the next generation.

- Each partial sees the same three columns.
- An empty neighbour with two partial neighbours sees the same three columns. With only one partial neighbour its sum belongs to 1, 2, 4 or 5. It remains empty.
- A full neighbour that stayed full must have one partial neighbour of height one and one empty neighbour. If a full column appears next to any of these full border columns, abandon reuse **before** computing that step. Otherwise the sum stays four.
- Outside the region, every window is uniform by column and the next centre is full exactly when one of the three columns is full. The XOR selects odd occupancy and the two outer columns together veto three. Mask off the cached region, then restore the full border.

This proves the invariant by induction until the guard fails. A lack of changes over a few observed generations alone would be unsafe. No whole-board history is added. The cyclic shifts include the end columns even at width three.

## Complexity and scope

|Program|Bytes|Lines|Change from frozen B|
|---|---:|---:|---|
|B|7,584|219|Frozen source|
|P|7,645|220|+61 bytes, +1 line|
|M|8,037|232|+453 bytes, +13 lines|
|R|8,098|233|+514 bytes, +14 lines|

Every staged solver imports only os, has a single copy of each function, and has the same I/O, sparse partitioning, and capped cache for exact periodic boards as B. The new guard holds a constant number of bit vectors of the band width. It can still run the full rule every generation in a pathological case. P and M are ablations so the extra complexity of R can be compared with each of its parts.

## Replay

On the original Windows host from the transfer worktree, put the sibling gameoflife-astra-20261226/bin on PATH. The unpacked official kit is in its adjacent kit directory. Reserve a single-core run and at least 1536 MiB available before running the heavy steps. Preserve previous measurements in a separate worktree. The runner keeps inputs and scratch output under work. Code intended for review and timing includes Windows process instrumentation and is outside the measured solvers.

```powershell
$env:REVIEW_CPU = '20'
$env:PATH = (Resolve-Path '../gameoflife-astra-20261226/bin').Path + ';' + $env:PATH
python3.13 -B -P -s ultra/trial.py grade exact
python3.13 -B -P -s ultra/heat.py
python3.13 -B -P -s ultra/summary.py
```

The last step only needs the raw measurement CSV, label key and inherited statistics files. The two development examples are the only official tests in the kit. Synthetic distributions are described by the pinned manifests. Neither a public tie nor a local CPU advantage predicts an official place.
