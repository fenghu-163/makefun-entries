# Three independent TSP trials

The frozen source is the common point of comparison. The alternatives are separate complete sources for inspection. They share its input/output contract. None looks up answers or dispatches on filenames. The experiment does not combine alternatives.

## Lanes

The original state is a path with internal set S and endpoint j outside S. For each last internal vertex i, pull its best path price from S without i, replicate the scalar, add the packed row of edges out of i and take a coordinate-wise minimum. The high bit in each 25-bit field covers a subtraction borrow. A set high bit after subtraction selects the low 24 bits of that difference. Subtracting the selected differences from the old row computes the minimum. No valid price reaches the high bit. An intermediate path uses at most eight edges and the final two paths use at most sixteen, each costing at most one million. Invalid endpoints are never read by a later transition. The join uses complementary disjoint internal sets and a shared endpoint, so symmetry permits closing the tour by reversing one path.

The main risk is complexity paid on every source load for work only needed after a search overflow. The added arithmetic must earn its place even if a single fallback microbenchmark looks good.

## Exchange

Delete the chosen root of a cycle. Its two incident edges and a spanning tree on the other vertices suffice for a relaxation. Reweighting each edge by a price per endpoint changes every cycle by the same amount. The initial relaxation is minimum by Prim plus the two cheapest root edges. A vertex with degree above two must omit one of its current edges. Branch on the first such omission, fixing earlier choices. For a tree edge, deleting it exposes a cut. XOR of the incidence masks on one side gives exactly that cut. The cheapest available replacement restores a minimum constrained tree. To see why, add the deleted edge back to any alternative tree, remove one edge of the resulting cycle across the cut, and compare with the parent optimum. That removed edge was outside the original tree and could not be fixed. For a root edge the exchange is simply the cheapest unused root edge.

When two incidences at a pivot are fixed, no spare edge at that pivot can belong to a feasible tour. Removing such spare edges leaves the current relaxation optimal. A connected n-edge solution with all degrees at most two is a cycle. The integer improvement test remains sound with fractional lower bounds. A depleted budget restarts from the unchanged exact subset DP. The risk is branching explosion when ties or separated groups make the relaxation weak.

## Balance

The original two-ended search now gets its first feasible cost by descending the search tree, saving a separate heuristic and its source. At a clear weight gap, inspect the components of the cheaper edges. In a connected graph, an independent majority A must use at least 2|A|−n internal tour edges. Opposite vertex price offsets on A and its complement cancel on cross edges. The lower bound stays valid under any prices because every vertex has degree two. The majority test affects speed only.

For disconnected components the solver takes nonnegative tolls off crossing edges. Selected path edges are charged at full reweighted cost. For each cut, a completion between opposite sides crosses at least once. A completion between endpoints on the same side crosses at least twice if it must visit the other side. The minimum spanning tree of the unseen vertices plus two endpoint attachments is a lower bound on the remaining reduced cost, even with negative reduced edges. Dominance, twin handling and the exact fallback remain unchanged. A weak first tour or excessive tolls can still increase work. Test graph families separately so a gain on unbalanced stress inputs cannot hide ordinary slowdowns.
