# CONFIRM · 五题报名决策盲审

[受审版本 c78f76c5](https://github.com/fenghu-163/makefun-entries/blob/c78f76c570a019200972fb5f62a1f744f5d923f8/README.md) 的金额和截止时间均正确。**目前可付款 0/4，支出 0，保留预算 5.00 USDC。** 方案 B 跳过 Knight Moves 和 Ice Slide。来源核清并另获授权后，四题报名费上限才是 2.70。

2026-12-27 07:31:19–25 北京时间匿名读取每题的比赛详情和下表链接的规则。逐题核对 `entryFeeUsd`、`entry_fee.amount_usd` 与六位小数的最小单位金额。`deadline`、开发阶段结束和 `deadlines.entries_close` 一致。表中时间均为服务器收件界线，须提前收到。

|题目与规则|报名费 USDC|UTC|北京时间 UTC+8|历史本地公开样例|
|---|---:|---|---|---|
|[WeightedTile B](https://make.fun/api/competitions/u-zbgdsb-weighted-sliding-tile-blitz-least-cost-exact-0a9dcd2b/requirements)|0.40|12-28 05:00|2026-12-28 13:00|f3f79176 · 100/100 · 2/2|
|[GameOfLife B](https://make.fun/api/competitions/u-zbgdsb-game-of-life-sprint-fastest-sparse-and-dense-0965d356/requirements)|0.40|12-28 05:00|2026-12-28 13:00|418984a9 · 100/100 · 2/2|
|[KenKen Cage BN](https://make.fun/api/competitions/u-bryanphan-kenken-cage-blitz-fastest-arithmetic-grid-b0c50530/requirements)|0.95|12-28 05:00|2026-12-28 13:00|5dbb7e49 · 100/100 · 3/3|
|[TSP V2](https://make.fun/api/competitions/u-bryanphan-exact-tsp-tour-blitz-fastest-shortest-f734cedb/requirements)|0.95|12-28 05:00|2026-12-28 13:00|45df0aae · 100/100 · 2/2|
|[Knight Moves](https://make.fun/api/competitions/u-kiencx-knight-moves-blitz-fastest-exact-python-c72472e8/requirements)|1.40|12-28 04:00|2026-12-28 12:00|2cfb95d6 · 100/100 · 3/3|
|[Ice Slide](https://make.fun/api/competitions/u-zbgdsb-ice-slide-blitz-fewest-slides-to-the-target-c20677af/requirements)|0.40|01-02 03:00|2027-01-02 11:00|原五题之外，未列入 B|

- 原五题按分相加为 40 + 40 + 95 + 95 + 140 = 410。B 只取前四项，累计 0.40、0.80、1.75、2.70，余额依次为 4.60、4.20、3.25、2.30。末笔若另收 0.01，付后只剩 2.29，应停在 3.25。
- 12 月 28 日 11:00 是计划停止新付款的时间。按每题 90 分钟倒推，05:00、06:30、08:00、09:30 整可分别安排 4、3、2、1 题，各晚一秒就少一题。08:00 已知首题跳过时，接下来两题合计 1.35，余 3.65。
- 核对了[两题预检](https://github.com/fenghu-163/makefun-entries/blob/6581d8c56ce03002c7ca6d0869758e1095561f78/evidence/dry-run.json)、[另三题来源索引](https://github.com/fenghu-163/makefun-entries/blob/150f8001acf8e526526113143b5a8cb80baa2a24/evidence/locators.json)及[四题所引原始诊断与评分](https://github.com/fenghu-163/makefun-entries/blob/c115dd21ba983f2cb8429eb7def2daa83aeb7180/evidence/replay.json)。五题都要求运行记录，既有 `other` 预检均缺 `--prompt-file`。现有证据只能追到派工，无法证实本人的原始输入和传递路径。原五题放行 0/5，B 放行 0/4。[Knight 单份预跑](https://github.com/fenghu-163/makefun-entries/blob/150f8001acf8e526526113143b5a8cb80baa2a24/evidence/check-knight.json)另有 0/171 行可归因，修订检查也未通过。

分数已按候选提交核对历史评分及逐例得分，本次未重新跑分或打包。未访问账户或钱包，未报名、付款或提交。
