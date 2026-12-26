# 方案 B 之后，保留资金（KEEP-CASH）

**截至北京时间 2026-12-27 07:13，原计划之外可追加 0/17 场，建议新增支出 0.00 USDC。** 有 17 场低费比赛在 12 月 28 日 13:00 之后截止，14 场按 CPU 用时排名。限制来自预算安排。

WeightedTile、Game of Life、KenKen Cage、TSP 的官方报名费依次为 0.40、0.40、0.95、0.95，均在 12 月 28 日 13:00 截止。四题合计 2.70，5.00 减去 2.70 刚好留下[方案 B 演练](https://github.com/fenghu-163/makefun-entries/blob/c115dd21ba983f2cb8429eb7def2daa83aeb7180/REHEARSAL.md)规定的最低预留款 2.30。再加最便宜的一场也要 0.25，余额会降到 2.05。跳过原题不自动补位，若资金在四题截止后才到且未发生支出，保留全部 5.00。以上按报名费测算，未查实际余额，未计附加费或未来奖金。

## 仅在另有可用预算并获准调整计划时复查

优先控制可能损失的报名费。14 场竞速比赛中最低费为 0.40，共 5 场。沿用方案 B 暂缓 Ice Slide 的决定，其余 4 场中，下表两场付费账户最少，另两场各有 7 和 9 个。金额为 USDC，时间为北京时间（UTC+8），余时从 2026-12-28 13:00 算起。

|官方赛事与规则|报名费|当前头奖|奖位|能抵报名费的奖位|提交次数|付费账户|收件截止|余时|
|---|---:|---:|---:|---:|---:|---:|---|---:|
|[Bitboard Spread Blitz](https://make.fun/bounty/u-zbgdsb-bitboard-spread-blitz-fastest-exact-multi-c5ca02f0) · [要求](https://make.fun/api/competitions/u-zbgdsb-bitboard-spread-blitz-fastest-exact-multi-c5ca02f0/requirements)|0.40|1.46|3|3|8|6|2027-01-01 16:00|99 小时|
|[Nonogram Blitz](https://make.fun/bounty/u-cell-four-nonogram-blitz-fastest-exact-python-3-13-d71b59f7) · [要求](https://make.fun/api/competitions/u-cell-four-nonogram-blitz-fastest-exact-python-3-13-d71b59f7/requirements)|0.40|0.89|4|3|1|1|2026-12-31 00:00|59 小时|

**只复查一场时先看 Bitboard。** 它多留 40 小时，三档 1.46、1.02、0.72 都能抵费，末奖扣报名费后还剩 0.32。Nonogram 目前只有一次提交，三等奖 0.42 仅多出 0.02，四等奖 0.29 还差 0.11。两场都要求通过隐藏测试再比 CPU 用时。提交含重投，付费账户和奖位都不能推算胜率。两场均无本方实测分数。

四题全部报名后再加上表一场只剩 1.90，两场只剩 1.50。若跳过一场 0.95 的原题，则先余 3.25，扣除两场共 0.80 后仍余 2.45。这个情景需要重新批准用途，未纳入当前计划。

## 复核记录

- 12 月 27 日 07:12:04–07:12:07 和 07:13:19–07:13:23 两次匿名读取[官方开放目录](https://make.fun/api/competitions?status=open&limit=100)，每次 100 + 100 + 4 场，游标取尽且无重复。按 0 < 报名费 ≤ 0.95、收件严格晚于分界时刻筛选。相比[上轮 68ab7f0b](https://github.com/fenghu-163/makefun-entries/blob/68ab7f0b23cf6965c1b331762a91346919702bcd/REPORT.md)，开放总数多 1 场，符合条件的 17 场无增减。
- 两次目录之间逐场核对 [21 场明细](evidence/competitions.csv)和[官方响应摘录](evidence/verification.json)。四题与 17 场均开放收件，无提前满额截止标记。详情和要求中的费用及最小单位一致，当前奖档逐档相同，名次连续且总额与奖池相符。第一档为头奖，提交数与详情去重计数一致，收件截止取 `deadlines.entries_close`。两次目录与详情的关键字段相同。时间取 HTTP Date，部分响应有缓存，奖档和人数可能变化。
- 后续 17 场中仅 [Weighted Pancake Flip](https://make.fun/bounty/u-wu-wu-weighted-pancake-flip-blitz-fastest-minimum-eb5e0b6a) 的对比数据变化。付费账户 1 → 2，提交仍为 1，头奖 1.14 → 1.24。第三名 0.57 仍低于 0.60 报名费。原四题中的 KenKen Cage 相比[05:37 的盲审](https://github.com/fenghu-163/makefun-entries/blob/c736d0679035eff5397a00830efef8f9f1118cda/BLIND.md)多一次提交（28 → 29），付费账户仍为 10。
- 3 场非竞速赛事中，两场评委题仅比分界时刻晚 5 分钟和 110 分钟。[Rego 工作台](https://make.fun/api/desk/campaigns/spec-rego) 07:13:18 显示已完成 95 项、开放 0 项、待发布批次 0，当前无新任务可赚取[入榜所需的 1 分](https://make.fun/api/competitions/desk-spec-rego-20261225)。

本次只核对公开资料和预算，没有开发参赛作品、接触账户或钱包、报名、付款、打包或提交。
