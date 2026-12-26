# Blind protocol

Scope locked before the new CPU measurements. No builder timing reports as inputs. Source is the anonymous pair, manifests and oracle under evidence/blind in f8791861e29df0f5053603669faf0da698cd3051. Only the generator from evidence/build/hold.py is needed for the additional inputs. A adds a parity identity and a comment to the shared algorithm. B is the shorter incumbent for the purpose of applying the review threshold.

* Use exact outputs, the supplied differential suite, fresh reference evaluations on all manifest entries and the two official public files. Reject any incorrect candidate.
* Main comparison is paired whole-suite user + kernel CPU time for all 43 manifest slots, with a common do-nothing control. Report original 10 and held 33 separately, plus first occurrence of each digest to expose repeats. No dropping slow boards. Report per-file gains and losses and wall/working set maxima.
* Cold = fresh interpreter per file, flags -P -s, input and output through the process driver's environment variables. Two blocks with reversed order. Each block has two qualification executions, one warmup and eight timed rounds. Trim one high and one low from each candidate's round totals, subtract the median null total. Report first five and all eight. Combine blocks by equal weight. Primary delta is 100 × (B - A) / B, positive favors A.
* Warm = solve(bytes) on resident data. One untimed and eight timed rounds with order balanced, four invocations per file per round for each solver and a trivial function. Same whole-suite estimator. This is a diagnostic of algorithm cost. Preloaded data cannot reproduce startup or file I/O.
* Adopt the extra logic only on a stable >3% net gain in both regimes including both cold blocks, no material complexity increase, and no evidence of a global regression. A single fast board, wall-time win or selected round cannot override the full comparison. No inference about unseen grader timings or leaderboard positions.

