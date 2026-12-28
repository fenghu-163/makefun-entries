# Static audit of R against frozen B

I checked ae0b8f3ff0109deae0c5e71c854cf72536469d0e in the transfer repository. The shortlisted file is 1c95c404b57e08290856f961472ad76d2dd1eff2. The frozen branch 7e2ee8a8f3a53570b6b413b09d80c42fc1d3812e and this tree both contain 59fb5bd79ef7aaadf4316000368cc0e39449d418 as blind/B.py. The harness assembles P and M as ablations from the two replacement functions, and asserts staged R and B equal the reviewed bytes before testing. These scripts and measurements are review artifacts only.

## General update

The bit at column w is a dead separator. A one-bit shift can dirty a separator but cannot cross it into another cell. Subsequent shifts for vertical neighbors are whole strides. On a torus R shifts the h rows to positions 1 through h. The two copies added at positions 0 and h+1 come from h and 1, respectively. Side rotations use all h+2 start bits, so the four corners are supplied too. The final mask removes separators and both copies before any cycle lookup. g=0 and cycle re-entry both undo the offset once. Equal masked boards at sample times are sufficient to skip a multiple of their distance, even when that distance exceeds the minimal period.

Each pair or triple supplies a units bit and a twos bit. Summing three units bits contributes at most one additional two. An odd parity among the four twos bits and exactly one occupied pair of those bits selects a single two. Three set bits necessarily occupy both pairs. Requiring odd units or previous life then gives exactly B3/S23.

## Three-row guard

On a three-row torus, each inclusive neighborhood is a sum of three column populations. A total of 3 fills a column, 4 preserves its cells, every other total clears it. In 0 through 9 only 3 and 4 have both low bits opposite the fours bit. A mixed column therefore keeps its precise original cells until it becomes uniform, and a uniform column can never become mixed.

R checks that the mixed set and the neighboring low bits were unchanged on a full step. This locks every mixed column and the populations it needs. An empty neighbor between one mixed and one uniform column sees 1, 2, 4 or 5, never 3. With mixed columns on both sides it sees exactly what it saw on the verified step. A full neighbor that survived that step must have one adjacent singleton and an empty other neighbor. Any adjacent full column invalidates that assumption. R leaves the shortcut **before** consuming that step, restores the mixed bits, and recomputes normally. Elsewhere the local total is a multiple of 3, so precisely one full column among three fills the center. The parity term excludes two, the extra mask excludes three. The branch also covers an all-uniform band, at the cost of running one ordinary step first.

## Risk and size

The diff replaces two functions, +48/−34 lines. B is 219 lines and 7,584 bytes, R is 233 lines and 8,098 bytes. The extra 514 bytes buy the reuse check and reconstruction, with one uniform update loop in place of the old one. Same public interface, standard library and asymptotic storage. The extra guard can cost time on fully uniform bands or frequent border invalidations. Tiny wrapped boards pay for two additional rows. The common sparse path can degrade for many scattered cells connected by short gaps, and long runs on much larger dense grids could retain up to 1,024 large cycle keys. The documented long soups are much smaller. No general worst-case time or memory guarantee follows.

Splitting on gaps greater than twice the batch length keeps dependency regions disjoint. The 32-step maximum and minimum side 64 ensure one strip per opposite side suffices for toroidal copies, including both corners. Cache keys cover the translated board, clipped dimensions and batch length. The unchanged threshold scan can change representation at 1,600 points without altering the rules. Checksum weights are one-based and reduced modulo 2^64 at output. The specified input uses LF, one file, dimensions at least three. There is no reliance on case names, reference bytes, hidden seeds or exact benchmark dimensions. The three-row specialization depends on a mathematical property of that geometry.
