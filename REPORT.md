# PAID PRE-RUN NOT SUBMITTED

## Exact TSP Tour Blitz

[Public listing](https://make.fun/bounty/u-bryanphan-exact-tsp-tour-blitz-fastest-shortest-f734cedb) · [Competition rules](https://make.fun/api/competitions/u-bryanphan-exact-tsp-tour-blitz-fastest-shortest-f734cedb) · [Official kit manifest](https://make.fun/api/competitions/u-bryanphan-exact-tsp-tour-blitz-fastest-shortest-f734cedb/kit)

The listing showed a 0.95 USDC entry fee and a deadline of 2026-12-28 05:00 UTC, or 13:00 in China. No registration, fee payment, wallet access or competition submission took place. The only remote delivery requested here is the Git transfer branch.

**Use source commit `45df0aaee784ab8542f81ceca970091e01ba1212` for the tested entry.** It contains only `main.py`, `verify.py` and the MIT `LICENSE`, totaling 16,571 bytes. Its child on `fenghu-163/makefun-entries` branch `transfer-20261226-tsp-prerun` adds this report and the worker evidence. Keep those two transfer files outside the entry repository. The official bundle remains incomplete.

## Verified specification

All 15 kit files matched the official manifest by size and SHA-256. The public record and kit agreed on competition bundle `4e0987c53c8b8fae6873954982fddf0964a7d43c0f071e5497bf7765c17d805e`. The downloaded kit archive had SHA-256 `769bc19fe503b1c43dc4d4e21601f819d752e68d40b868f9b5849acd5a22f675`.

* Run `python3 -P -s main.py` with CPython 3.13, one CPU, 1024 MB, standard library only, no network. The repository cap is 1 MiB.
* Each run reads a single `/input/<id>.in` and writes `/output/<id>.out`. The process driver supplies `MAKEFUN_INPUT_DIR` and `MAKEFUN_OUTPUT_DIR`. The detailed rules explicitly override the listing's stdin example.
* Process 1–32 graphs in order. Each has 3–16 cities, a symmetric complete integer matrix, zero diagonal and weights in [0, 1000000]. Return the minimum Hamiltonian cycle weight including the return to city 0. Output one decimal line per graph, identical across runs.
* Wall caps including startup are 1900 ms for files reaching 16 cities, 1000 ms for 15, and 800 ms otherwise. All ten hidden files must pass. Ranking uses repeated CPU times net of a blank control, subject to the confidence rule. Hidden cases and official timings are unknown.

## Versions and correctness

**V1** at `3dd36b07c1735b3f3d7bd7ad67ac80d41875e1c0` used meet-in-the-middle Held–Karp. For each internal vertex set S and endpoint j outside it, the recurrence appends j to a best path ending at some i in S. Combine two paths from 0 to j with disjoint internal sets covering every other vertex. Symmetry permits reversing one path. Every cycle has a middle vertex with these two set sizes, so retaining only sets through half size suffices. V1 was implemented, checked and timed before building V2. Its main.py SHA-256 is `b83fdc41e3a6f32a13888801b02ce6e45b95f467a8b75ac816c48aec4f04ffc7`.

**V2** began at `260b5aaf09a35378c3495dd6b15c45016af1ee7f`. Final main.py SHA-256 is `71f13f00c2ba7c4ff3328b70e6883cc2e3a22fcb7b16f397ecd4bbe65112b10f`.

1. Direct formulas solve three and four cities. For a recognized tree metric, verifying every added leaf against all earlier distances proves the representation. A tour crosses each tree edge at least twice, and a doubled traversal attains that cost after shortcutting. For additive weights, every tour has the same cost by degree two.
2. Grow a path at either endpoint. A nearest-neighbor tour improved by 2-opt gives an upper bound. A complete cycle can be rotated to any starting city. Fixing which end to extend still explores a representative of every completion. Reversals share a state. An equal or cheaper existing path with the same endpoints and unseen set dominates. Swapping unseen vertices with identical distances to every third vertex preserves the cost.
3. Subtract vertex prices from incident edges and restore twice the price sum once per cycle. For clusters, also subtract nonnegative tolls across selected cuts. The current path is charged actual crossings. A completion with endpoints on opposite sides must cross at least once. With both endpoints on one side and unseen cities on the other, it must cross at least twice.
4. An unseen path is a spanning tree. Its minimum spanning tree cost and the two cheapest feasible end attachments give a lower bound after adding the unavoidable tolls. With two or more unseen vertices the attachments must be distinct. Prim uses bitsets ordered by reduced weight, including negative reduced edges. All prices are integers in units of 1/32. Any improvement of an original integer tour costs at least 32 such units.
5. A node budget limits search to 2,500 visits through 14 cities and 10,000 above that. On exhaustion the program solves the original graph by V1, discarding the unfinished search.

## Checks and timing

The official offline `grade-local --driver process --worktree --json` returned valid, 2/2 files and 100 points for V1, the first V2 and the final source. The two public files have ten graphs, including a hard 16-city case. Run `python3 -B verify.py <kit>/examples` in the source directory to rerun the checker.

* Exhaustive edge assignments on 1,780 small graphs and permutation enumeration on 936 generated graphs agreed.
* A separately written forward subset DP checked another 221 graphs. All 1,157 relabeling checks agreed. Additional runs compared 36 forced fallbacks against both the normal solver and forward DP.
* A deliberately imbalanced two-group family exposed a slow case. Before symmetry reduction, 32 such 14-city graphs took 808.9 ms in one process. The final replay took 43.0 ms. Single 15- and 16-city versions took 31.1 and 32.0 ms. These stress results do not bound all possible batches.

Local tests used CPython 3.13.16 on Windows, pinned to one logical CPU of a Ryzen 9 7940HX. A seeded synthetic suite (26842) had 95 graphs in ten files with largest sizes 16, 16, 16, 16, 15, 15, 14, 14, 13 and 12. It includes uniform random, heavy, plane, cluster, low-cardinality, tree, line, planted and constant distances. These are independent generated inputs. The organizer's hidden search-tuned cases were unavailable.

Seven rounds rotated execution order by file and round, with a fresh process per file and exact output checks. Values below are milliseconds. Suite medians are computed on per-round totals. The blank process only starts Python with an empty script.

| Measurement | V1 | Final V2 | Blank |
| --- | ---: | ---: | ---: |
| Public brief, median wall | 28.618 | 30.368 | 27.304 |
| Public practice, median wall | 111.512 | 32.074 | 25.407 |
| Ten synthetic files, median wall | 855.507 | 341.066 | 312.877 |
| Ten synthetic files, median CPU | 765.625 | 281.250 | 234.375 |
| Slowest single run across public and synthetic files | 170.555 | 53.715 | 57.947 |
| Public practice, median in-process solve | 109.347 | 1.717 | — |
| Ten synthetic files, median in-process solve | 739.392 | 12.122 | — |

Windows process CPU accounting advanced in 15.625 ms ticks and system load varied. Placement and statistical confidence cannot be inferred from these local results.

## Provenance and remaining gate

Route `astra`. One Codex CLI 0.177.4 worker, OpenAI `gpt-6.3-astra`, effort `ultra`. Session `01a2b2af-b414-72a3-964f-775a2e1aeee4` started at `2026-12-26T14:09:49.271Z`. The worker built and ran both versions directly. No subagents ran. Independent review is deferred until the Antigravity channel returns. Available RAM reported immediately before packaging was 1.956 GiB.

The transfer archive `transcripts.tar.gz` has SHA-256 `39878ced4445710c8879e46ef9a077fae5e733e16a3e55ad68f7a86999f4fd96`. It contains a **privacy-filtered excerpt** of the actual worker recording under `sessions/codex/`, through `2026-12-26T14:33:44.556Z`. Its 259 records include original timestamps, usage, entry edits, benchmark output and 35 paired calls. The JSONL SHA-256 is `805b2ffc5b3c5ed9e16b4a1da8a9a26bc0a6e87a1021dc627fc3899a1fa0c547`. Personal paths, dispatch metadata, unrelated workspace data and private runtime context are excluded or masked. The source recording remains unchanged locally. Local privacy scans checked the source and extract for personal identifiers and credential patterns, and the archive was read back and compared byte for byte.

The official offline `bundle` command exited 1 and produced no official bundle. It recognized the worker handoff as an agent brief. The original human prompt, system prompt and instruction files were absent from the export. No prompt, parent session or run record was fabricated.

The official offline `check --json` against the clean source commit and transfer archive returned 15 passes, 6 skips, 5 checks left to submission and one failure, `transcripts_run_record`. The kit credited 195 of 404 counted lines, 48.2%, and recognized three main.py edits. It warned that usage was unpriced and that gitleaks was unavailable.

**The entry is not cleared for submission.** The coordinator would need to assemble a compliant bundle with authentic full session records, the parent chain, original prompt and required authorized context, then rerun the checks. The transfer excerpt alone cannot satisfy the run-record requirement. Any future paid action requires separate authorization.
