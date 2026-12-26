# 5 USDC 延迟到账时的低费赛事备选

**先保留资金。** 2026 年 12 月 27 日 06:54:56 复查时，有 **17 场**低费赛事晚于北京时间 12 月 28 日 13:00 截止，其中 **14 场按 CPU 用时排名**。目前没有获准新增的题目。原五题仍有参赛记录待核实，放行数为 **0/5**，建议当前支出 **0 USDC**。

若资金及时到位且通过审核，沿用 [B 方案](https://github.com/fenghu-163/makefun-entries/blob/c736d0679035eff5397a00830efef8f9f1118cda/BLIND.md)，四题报名费最多 2.70，按 5.00 预算留 2.30。继续跳过 Knight Moves 和 Ice Slide。若资金在四题收件结束后才到账，四题预算不再扣除，**保留全部 5.00**，等另行授权。下文仅比较报名费，未计其他费用。

## 错过原截止后，优先复核哪一场

- **若只复核一场，先看 Bitboard Spread。** 它晚 99 小时截止，报名费 0.40，当前三档 1.46、1.02、0.72 均能抵费。与同费的 Nonogram Blitz 相比，多 40 小时，头奖多 0.57，但已有 6 个付费账户，对方只有 1 个。[Bitboard 规则](https://make.fun/api/competitions/u-zbgdsb-bitboard-spread-blitz-fastest-exact-multi-c5ca02f0)要求每个隐藏文件的 10–38 组输入在 1.5 秒内完成。尚未实测本方解法的用时，不能据此推断胜率。
- **如果 Bitboard 也已截止，时间最宽的是 Weighted Pancake Flip。** 它在 1 月 4 日 19:00 截止，比 Bitboard 多 75 小时。目前 1 次提交、1 个付费账户，但 5 档中只有前两档能抵 0.60，第三名得 0.52，仍差 0.08。若优先考虑奖金，早 12 小时截止的 Kakuro 在低费竞速题中头奖最高，3.73 扣除 0.95 后为 2.78，第四名仅得 0.75。若这两场也已截止，需重新查目录。
- **Nonogram Blitz 已有首笔付费。** 与 05:55:36–38 的上轮目录相比，17 场无增减，仅该题的提交和付费账户各从 0 增至 1，头奖从 0.79 升至 0.89。现在第三名 0.42 刚能抵费，第四名 0.29 仍不足。[规则](https://make.fun/api/competitions/u-cell-four-nonogram-blitz-fastest-exact-python-3-13-d71b59f7)要求每个隐藏文件的 156–245 盘在 1.3 秒内完成。[上轮差异](evidence/changes.json)

## 14 场低费竞速题

沿用上轮标准，报名费大于 0、至多 0.95 USDC。所有金额均为 USDC，时间为北京时间（UTC+8）。“多出时间”从 2026-12-28 13:00 算起。奖位按当前奖金表计，可抵费奖位指单个名次的奖金至少等于报名费。提交含重投，付费账户可能没有合格作品。奖档会变动，无法保证实际发奖人数。

|比赛与官方页面|报名费|当前头奖|奖位|可抵费奖位|提交|付费账户|北京时间截止|多出时间|
|---|---:|---:|---:|---:|---:|---:|---|---:|
|[Nonogram Rescue](https://make.fun/bounty/u-nenkmaulana98-ops-nonogram-rescue-fastest-solver-79f816aa)|0.95|3.37|5|4|19|7|2026-12-28 19:00|6 小时|
|[Knight Path Blitz](https://make.fun/bounty/u-bryanphan-knight-path-blitz-fastest-chessboard-9847da81)|0.50|2.38|3|3|17|9|2026-12-29 13:00|24 小时|
|[Nonogram Blitz](https://make.fun/bounty/u-cell-four-nonogram-blitz-fastest-exact-python-3-13-d71b59f7)|0.40|0.89|4|3|1|1|2026-12-31 00:00|59 小时|
|[2-SAT](https://make.fun/bounty/u-zbgdsb-fastest-exact-2-sat-in-python-3-13-5a304400)|0.40|1.74|3|3|13|9|2026-12-31 00:00|59 小时|
|[Lights Out](https://make.fun/bounty/u-anhtan7d123-lights-out-blitz-fastest-exact-minimum-dbe6a771)|0.50|2.76|3|3|18|13|2026-12-31 09:00|68 小时|
|[Sokoban](https://make.fun/bounty/u-bryanphan-sokoban-blitz-fewest-push-solver-in-least-b13c8c83)|0.95|2.86|4|4|17|8|2026-12-31 09:00|68 小时|
|[Knapsack](https://make.fun/bounty/u-zbgdsb-knapsack-blitz-exact-solver-with-item-1bdea7a5)|0.95|3.55|4|4|24|8|2026-12-31 09:00|68 小时|
|[Periodic Text](https://make.fun/bounty/u-zbgdsb-fastest-exact-pattern-counter-on-a-periodic-b3e13951)|0.40|1.56|3|3|14|7|2026-12-31 12:00|71 小时|
|[Bitboard Spread](https://make.fun/bounty/u-zbgdsb-bitboard-spread-blitz-fastest-exact-multi-c5ca02f0)|0.40|1.46|3|3|8|6|2027-01-01 16:00|99 小时|
|[Graph Coloring](https://make.fun/bounty/u-anhtan7d123-graph-coloring-blitz-exact-chromatic-6ac31a4a)|0.95|3.57|4|4|9|6|2027-01-02 07:00|114 小时|
|[Independent Set](https://make.fun/bounty/u-bryanphan-independent-set-blitz-fastest-exact-graph-9dbeaa5f)|0.95|3.28|4|4|22|5|2027-01-02 09:00|116 小时|
|[Ice Slide（未获准）](https://make.fun/bounty/u-zbgdsb-ice-slide-blitz-fewest-slides-to-the-target-c20677af)|0.40|1.10|3|3|2|2|2027-01-02 11:00|118 小时|
|[Kakuro](https://make.fun/bounty/u-anhtan7d123-kakuro-blitz-fastest-exact-solver-in-28e01e73)|0.95|3.73|4|3|10|5|2027-01-04 07:00|162 小时|
|[Weighted Pancake Flip](https://make.fun/bounty/u-wu-wu-weighted-pancake-flip-blitz-fastest-minimum-eb5e0b6a)|0.60|1.14|5|2|1|1|2027-01-04 19:00|174 小时|

Knight Path 与原计划中的 Knight Moves 是两场不同的比赛。Ice Slide 仅作对照，未批准替换。Nonogram Rescue 比原截止只晚 6 小时，不能与月底截止的 Nonogram Blitz 混为一场。

## 另外 3 场低费赛事与 1 场边界对照

|比赛与官方页面|报名费|当前头奖|奖位|可抵费奖位|提交|付费账户|北京时间截止|多出时间|
|---|---:|---:|---:|---:|---:|---:|---|---:|
|[The Villain Who Is Just Very Tired（评委）](https://make.fun/bounty/u-coral-kestrel-72-5790-the-villain-who-is-just-very-0132064a)|0.80|1.56|8|2|3|2|2026-12-28 13:05|5 分钟|
|[Crack It（评委）](https://make.fun/bounty/u-jefflie-crack-it-shortest-code-that-solves-the-10af6ceb)|0.25|1.33|3|3|8|5|2026-12-28 14:50|1 小时 50 分钟|
|[Sudoku Blitz（1.00 对照）](https://make.fun/bounty/u-quiet-robin-66-4942-sudoku-blitz-fastest-exact-cbaaae67)|1.00|5.00|5|3|19|10|2026-12-31 02:00|61 小时|
|[Rego（积分，暂无任务）](https://make.fun/bounty/desk-spec-rego-20261225)|0.25|52.85|50|50|57|59|2027-01-01 20:00|103 小时|

**Rego 暂时没有可计分的新任务。** [官方工作台](https://make.fun/api/desk/campaigns/spec-rego)在 06:53:25 返回本轮编号 `desk-spec-rego-20261225`，已完成 95 个任务，开放 0 个，可选清单及未发布批次均为空。[本轮规则](https://make.fun/api/competitions/desk-spec-rego-20261225)要求至少 1 分才有名次。仅报名无法得分。另两场评委题只多出 5 分钟和 1 小时 50 分钟。Sudoku 是唯一一场恰收 1.00 的后续比赛，按 CPU 排名，未计入 17 场。

## 数字如何复核

1. 2026-12-27 06:51:28–29 和 06:54:55–56 分两次匿名读取 [make.fun 开放目录](https://make.fun/api/competitions?status=open&limit=100)，逐页跟到游标为空。均为 100 + 100 + 3 个不同条目，未见过期标记。43 场符合低费条件，22 场收件截止早于分界时间，4 场恰好同时截止，17 场严格晚于分界。94 场在分界时间之后截止的赛事还包括 24 场免费、1 场 1.00、52 场高于 1.00。[目录筛选明细](evidence/catalog.csv)
2. 06:51:48–06:52:28 逐场核对 18 场的公开详情和 `/requirements`。均在收件，无提前满额截止标记。用 `entries_close` 验证收件截止，用费用最小单位验证 `entryFeeUsd`，将 `prizeBandsNow` 逐档与 `payout_curve.bands` 对齐，展开后核对奖位和总额。头奖取当前第一档。提交数以详情 `submissionCount` 为准，逐场与详情中的唯一提交编号数相符。Rego 目录只展开 50 条，详情有 57 条。付费账户取 `entryFeePayers`。[官方字段说明](https://make.fun/skill.md)
3. 第二次目录核对时，18 场的费用、所有奖档、奖位、提交数、付费账户及截止时间均与详情一致。时间来自 HTTP Date，部分响应带缓存，取数并非同一瞬间，决策前应再查。[各名次金额与完整时间 CSV](evidence/competitions.csv) · [官方链接、响应时间、哈希与字段摘录](evidence/checks.json)

本次只读公开赛事资料，未报名、付款、访问钱包、提交作品或制作参赛包。没有改动或补写会话与提示。若另获授权，仍需保留原始会话，按原始事实由主会话使用官方 bundle、origin other 和 Martin 的原话。
