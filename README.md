# Frozen entry verification, 2026-12-27

KenKen KEEP B at 5dbb7e493063e9f7e5fa08bb61a157bfbe792e64 scored 100/100 (3/3). All 30 separate processes matched the committed reference bytes, covering 849/849 fixed, 83/83 boundary and 192/192 holdout puzzles. The first harness attempt put an output folder inside the input directory. The complete rerun used separate directories.

TSP V2 at 45df0aaee784ab8542f81ceca970091e01ba1212 scored 100/100 (2/2). Both local grades reproduced with clean pinned checkouts. These are local results only.

Run replay.py from the parent workspace with Windows Python 3.13, Node and the original local kit and repository layout. The script uses one logical CPU and waits for 1536 MiB before each test. Initial available RAM was 1880 MiB. Final grade starts had 1685 and 1686 MiB. KenKen case starts ranged from 1582 to 1676 MiB.

The two entry JSON files contain Git blobs and SHA-256 digests. cases.json identifies the blind reviews and records input and matched output hashes. Raw local logs are excluded.
