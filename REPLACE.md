# Knight 要不要换题

**今晚先留钱。** 按只打磨现有作品的范围，保留 Knight 的 A 版作回退，跳过 1.40 USDC 报名费。WeightedTile、Game of Life、KenKen Cage 和 TSP 即使全过检查，合计也只需 **2.70**，5.00 中还剩 **2.30**。已有预跑作品里，没找到能按这次来源要求直接替上的一题。若晚间另行决定允许新做一题，优先复核 **Ice Slide**，只选一题时合计 **3.10**，余 **1.90**。这些数只计报名费，未计可能的网络费用。

[原 Knight Moves](https://make.fun/bounty/u-kiencx-knight-moves-blitz-fastest-exact-python-c72472e8) 的 [独立盲审](https://github.com/fenghu-163/makefun-entries/blob/999d50339e99e78b7eba66bef60054e7213a6f1d/BLIND.md)支持保留 A。它的 LF 版 `2cfb95d6` 旧检查在作者写入、有效修订和运行记录三项失败。[前次修复计划](https://github.com/fenghu-163/makefun-entries/blob/1f89780b76f1581067cb539226b5b284541906c0/FIXPLAN.md)中的另外四题仍各自需要放行。今晚不必为凑满五题挤掉这些核查。

## 三个低价候选

时间均为北京时间（UTC+8）。用 **2026-12-27 20:00** 估算剩余时间，实际启动每晚一小时，各减一小时。金额单位为 USDC。头奖取本轮实时第一名，提交次数含重投，付费账户未必都有合格作品。数据于 **2026-12-27 05:00:39–41** 再核。

|优先看哪题|费|头奖|付奖名次|末名奖|提交 / 付费账户|收件截止|可用小时|
|---|---:|---:|---:|---:|---:|---|---:|
|1 [Ice Slide](https://make.fun/bounty/u-zbgdsb-ice-slide-blitz-fewest-slides-to-the-target-c20677af)|0.40|1.10|3|0.54|2 / 2|2027-01-02 11:00|135|
|2 [Bitboard Spread](https://make.fun/bounty/u-zbgdsb-bitboard-spread-blitz-fastest-exact-multi-c5ca02f0)|0.40|1.46|3|0.72|8 / 6|2027-01-01 16:00|116|
|3 [Knight Path](https://make.fun/bounty/u-bryanphan-knight-path-blitz-fastest-chessboard-9847da81)|0.50|2.38|3|0.95|17 / 9|2026-12-29 13:00|41|
|原 Knight Moves|1.40|5.54|5|1.34|46 / 12|2026-12-28 12:00|16|

排序优先考虑一次能少花多少钱、四题收件后还剩多少时间，以及已有付费账户和付奖名次的差距。三题的末名奖目前均高于报名费。平台保留自有作品占位的规则，参赛人数还会增加。三题都要求隐藏测试全过，再按净 CPU 时间竞争，完全同分先收者优先。**不能把 2 人付费、3 名有奖解读成保底。**

1. **Ice Slide** 最适合等其余四题收件后再决定，届时仍有 118 小时。刚上线约 5.6 小时，人数优势可能很快消失。滑行途中经过目标也算到达。隐藏测试每文件串联 90–100 组输入，整文件限时 1.5 秒。下一轮盲评为 12 月 29 日 03:16:51.333，错过这一轮仍可在收件截止前参赛。若晚间已与第二题同样拥挤，先看第二题更高的头奖和末名奖。
2. **Bitboard Spread** 比第一题多 0.36 头奖，剩余时间少 19 小时。横向或纵向环绕、四邻或八邻、多个颜色同轮争夺的组合都影响正确性。每文件串联 10–38 组，限时 1.5 秒。四题截止后仍有 99 小时。
3. **Knight Path** 与旧题同为障碍棋盘上的骑士最短路，费用少 0.90，截止晚 25 小时。旧题终点为 G，棋盘最大 100×100，每组最多 50 盘。新题终点为 E，最大 128×128，最多 64 盘，按用例限时 1 或 1.6 秒。旧 A 不能原样使用，来源缺口也会影响复用。四题截止后只剩 24 小时。五题费用合计 3.20，余 1.80。

本机现有题目目录和交接分支中未发现这三个编号的就绪作品。三个名次仅供规划，均未施工。若继续限于现有作品、核不清原始会话或需要牺牲前四题的检查时间，保留余额。

## 为什么暂缓已有预跑和其他低价题

|现有题目|费|头奖|付奖名次|提交 / 付费账户|收件截止|主要问题|
|---|---:|---:|---:|---:|---|---|
|[Masyu](https://make.fun/bounty/u-bryanphan-masyu-blitz-fastest-exact-pearl-loop-76e7f00e)|1.75|6.62|5|7 / 6|2027-01-05 02:00|旧会话来源需复核，末名 1.21|
|[Word Ladder](https://make.fun/bounty/u-bryanphan-word-ladder-blitz-fastest-shortest-chain-4c9b19c9)|1.75|6.62|5|8 / 6|2027-01-05 02:00|同上，公开成绩仅见交接说明|
|[Sudoku 64](https://make.fun/bounty/u-anhtan7d123-sudoku-blitz-fastest-64-grid-python-3-1b9a4cb8)|1.75|6.61|5|9 / 7|2027-01-05 05:00|旧会话来源需复核，末名 1.62|
|[15 Puzzle](https://make.fun/bounty/u-kin-15-puzzle-blitz-fastest-exact-solver-wins-adbfbb02)|1.85|6.12|5|21 / 8|2026-12-28 17:00|旧运行记录失败，四题收件后仅余 4 小时|
|[KenKen](https://make.fun/bounty/u-anhtan7d123-kenken-blitz-fastest-exact-solver-in-1db7f43b)|1.75|9.68|5|45 / 16|2026-12-28 12:00|旧运行记录失败，与原题同时截止|
|[Maximum Flow](https://make.fun/bounty/u-bryanphan-maximum-flow-blitz-fastest-exact-min-cut-c699727b)|1.75|6.21|5|61 / 18|2026-12-28 13:00|旧来源需复核，与其他四题同时截止|

如果只查一份现有作品的原件，先看 **Masyu**。它与 Word Ladder 同费同奖，提交更少，有 4/4 公开用例的本地评分文件。前三题任选一题，加上原来四题共需 4.45，且都要进前三才能按当前分奖覆盖报名费。

三题旧检查各读到 7 份 Antigravity 会话，Maximum Flow 为 8 份，记录显示 `typed`。这次派工要求主会话在正式提交时用官方 bundle，按真实起点提供 `origin other` 和 Martin 的原话。不能直接沿用旧包、改写会话或把本次派工当原话。三道 1 月旧题的 YAML 均相符，旧规则文本的唯一差别是评测程序源码包的哈希，CLI 文件也已更新。旧检查结果只作参考。[本地证据](evidence/preflight.json)标出提交、失败项和文件差异。

- 同价的 [2-SAT](https://make.fun/bounty/u-zbgdsb-fastest-exact-2-sat-in-python-3-13-5a304400) 和 [周期文本计数](https://make.fun/bounty/u-zbgdsb-fastest-exact-pattern-counter-on-a-periodic-b3e13951) 头奖为 1.74、1.56，各付 3 名，已有 13 / 9、14 / 7 次提交 / 付费账户，剩 76、88 小时。比前两名更挤、时间更短。[图着色](https://make.fun/bounty/u-anhtan7d123-graph-coloring-blitz-exact-chromatic-6ac31a4a) 有 4 个奖位，9 次提交、6 个付费账户，头奖 3.57，截止 2027-01-02 07:00。需另做精确求解及着色验证，0.95 费用高于前三。
- [Weighted Pancake](https://make.fun/bounty/u-wu-wu-weighted-pancake-flip-blitz-fastest-minimum-eb5e0b6a) 只有 1 次提交、1 个付费账户，2027-01-04 19:00 截止，费 0.60，头奖 1.14，虽付 5 名，只有前两名够抵费。[Weighted Set Cover](https://make.fun/bounty/u-anhtan7d123-set-cover-blitz-fastest-exact-weighted-323ebce7) 有 2 次提交、2 个付费账户，2027-01-05 05:00 截止，费 1.75，头奖 4.83，5 名中仅前三名抵费。均需新做。
- [Rego](https://make.fun/bounty/desk-spec-rego-20261225) 费 0.25，实时头奖 52.85，付 50 名，57 次提交、59 个付费账户，2027-01-01 20:00 截止。按工作台上首先通过的开发任务累积积分，需要持续开发。[Crack It](https://make.fun/bounty/u-jefflie-crack-it-shortest-code-that-solves-the-10af6ceb) 同价，头奖 1.33，付 3 名，8 次提交、5 个付费账户，2026-12-28 14:50 截止，评委比较代码文本，代码片段不执行。[N-Queens](https://make.fun/bounty/u-kiencx-n-queens-blitz-fastest-exact-solution-counter-a910d1cd) 在假设启动时刻即截止。

## 如何核对

- 12 月 27 日 04:50:29–04:51:24 串行匿名读取 [make.fun 公开目录](https://make.fun/api/competitions?status=open&limit=100)。[三页清单](evidence/catalog.json)共 202 个唯一条目，90 个 Code 中 7 个在当日 18:00 前截止，8 个后截止但免费。余下 75 个付费题均不超过 2.30，另纳入 Growth 分类下的 Crack It。提前用 18:00 扫描，避免漏掉晚间开工时刻附近的题。
- 04:51:52–04:58:40 将 76 题的[详情、requirements 和 kit 清单](evidence/official.json)按 slug 关联，核对费用、收件时间、开发期结束时间、bundle SHA-256、逐档分奖及人数加权总额。73 题按 CPU 排名，其余为压缩大小、工作台积分、评委评分各一题。05:00:36–05:01:09 [再次翻页并重查候选及变化项](evidence/refresh.json)，范围不变。8 题各多一次提交，费、头奖、名次和付费账户未变。表中使用复核值，原始详情留存前值。[76 题一览](evidence/comparison.csv)列出每题的时间戳、官方页、头奖、费、末名奖和能覆盖报名费的名次数。
- [逐文件核验](evidence/kit-checks.json)列出 15 题的 SHA-256 和行号。前三名分别读取官方 [Ice Slide kit](https://make.fun/api/competitions/u-zbgdsb-ice-slide-blitz-fewest-slides-to-the-target-c20677af/kit?format=json)、[Bitboard Spread kit](https://make.fun/api/competitions/u-zbgdsb-bitboard-spread-blitz-fastest-exact-multi-c5ca02f0/kit?format=json)、[Knight Path kit](https://make.fun/api/competitions/u-bryanphan-knight-path-blitz-fastest-chessboard-9847da81/kit?format=json) 及公开原件，YAML 和规则均与线上清单相符。YAML 第 165、181、123 行给出收件截止，分别为 03:00、08:00、05:00 UTC。基础头奖依次为 0.91、0.91、1.25。表中头奖另含实时分成，采用 `prizeBandsNow` 第一档，并与 `payout_curve.bands` 逐档核对。动态提交数取 `submissionCount`，账户数取 `entryFeePayers`。静态 kit 不含实时人数，奖金会随付费情况变动。
- [Orca 原样导出](evidence/replace-orca.json)来自本任务 `orca agent read orca_session_id:ef5181aa-55cc-4b23-84c5-b4ae12e8ef4b --limit 100 --json` 的 stdout。Orca 返回 `limited=true`，仅有 27 条记录，缺少开头和导出后的提交、回报。原生 Codex 会话 `01a2b41d-99fb-7eb3-881b-8bf493ba683c` 留在本机。全程只读查询，未启动旧模型、改动作品、测试求解器、报名、付款、操作钱包、制作参赛包或提交作品。
