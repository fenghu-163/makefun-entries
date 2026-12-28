# Volt Paw

[![make.fun · u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31](https://make.fun/badge/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31.svg)](https://make.fun/bounty/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31)
[![rank](https://make.fun/badge/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/fenghu-163/makefun-entries/rank.svg)](https://make.fun/bounty/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31)
[![reward](https://make.fun/badge/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/fenghu-163/makefun-entries/reward.svg)](https://make.fun/bounty/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31)

![Volt Paw title screen](screenshots/1-title.jpg)

Open [game/index.html](game/index.html) in desktop Chrome. All graphics and sounds run locally.

Press **Space**, click or tap to start. Hit the same button to jump between the two rails. Take the yellow bolt at each crossing. A red mine costs a heart and breaks your chain. Reach 60 seconds or lose three hearts to finish, then press again to retry.

An early switch banks 100 points. For a **Perfect**, leave the dangerous rail 6–14 ticks before a crossing to bank 250. One tick lasts 1/60 second. The multiplier increases every four consecutive bolts, up to ×8. When two bolts appear on the same rail, you can stay safe or risk an extra flip out and back to score a second Perfect.

| Live sprint | Finish |
| --- | --- |
| ![Changing rails](screenshots/2-sprint.jpg) | ![Score and restart](screenshots/3-retry.jpg) |

## Local checks

Run `node test.mjs` on Node 22 to test the timing boundaries, a knockout and 32 full runs. To reproduce the offline dossier, set `MAKEFUN_OUTPUT_DIR` to a new directory and run `node main.ts`. The game itself needs no setup.

The game is original. The unchanged dossier library in `vendor/` comes from the [Neon Arcade Sprint kit](https://make.fun/c/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31).

## Verification

The three images are full 1280 × 800 Chrome renders. [Offline replay](evidence/offline.json) records their states and the Space presses in ticks. For capture, the browser supplied a clock starting the run at 302 ms and a random stream seeded with 155. The game itself has no replay or screenshot mode. At tick 3,159, 14 ticks after a flip, the HUD shows 62,950 points and eight seconds left. The simulation test reproduces that frame and the 81,750-point clear at tick 3,600 with 32 Perfect catches and a 75-bolt streak.

[Real-time play](evidence/realtime.json) used a local static server, normal browser time, keyboard and pointer input, and a connection policy blocking external resources. [Build results](evidence/verified.json) record the two identical Node 22 outputs, JPEG hashes and independent dossier rebuild. The official judge compares screenshots and a short source outline on the server. Arcade points do not determine the competition rank.
