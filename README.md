# 12 月 27 日晚 · 四题顺序复核

**KEEP 方案 B 的核验顺序，STOP 付款。当前可付 0/4，本次支出 0。** 即使 5.00 USDC 到账，按现有证据也应全留。核对[决策包 c78f76c5](https://github.com/fenghu-163/makefun-entries/blob/c78f76c570a019200972fb5f62a1f744f5d923f8/README.md)、[盲审 57768ac5](https://github.com/fenghu-163/makefun-entries/blob/57768ac54e5e54c4a68fd67477fe2c7869ded835/BLIND.md)和[交接 4e773e84](https://github.com/fenghu-163/makefun-entries/blob/4e773e84364544af9643b0840c2c7e35c5fa5fb4/README.md)，未发现顺序、报名费或收件截止错误。交接首页引用的是较早的手册盲审 `c736d067`，两份盲审结论一致。

以下均为北京时间（UTC+8）。12 月 27 日 18:00 先查来源、权限、资金和实时规则。四题均须在 **2026-12-28 13:00 前由服务器收件**。下表假设起始可用 5.00、逐题获准、此前未付且无附加费。

|核验时段|候选与官方规则|本题 USDC|累计|余款|
|---|---|---:|---:|---:|
|19:00–20:30|[WeightedTile B](https://make.fun/api/competitions/u-zbgdsb-weighted-sliding-tile-blitz-least-cost-exact-0a9dcd2b/requirements) · `f3f79176`|0.40|0.40|4.60|
|20:30–22:00|[GameOfLife B](https://make.fun/api/competitions/u-zbgdsb-game-of-life-sprint-fastest-sparse-and-dense-0965d356/requirements) · `418984a9`|0.40|0.80|4.20|
|22:00–23:30|[KenKen Cage BN](https://make.fun/api/competitions/u-bryanphan-kenken-cage-blitz-fastest-arithmetic-grid-b0c50530/requirements) · `5dbb7e49`|0.95|1.75|3.25|
|23:30–次日 01:00|[TSP V2](https://make.fun/api/competitions/u-bryanphan-exact-tsp-tour-blitz-fastest-shortest-f734cedb/requirements) · `45df0aae`|0.95|2.70|2.30|

**跳过两题，不补位。** [Knight Moves](https://make.fun/api/competitions/u-kiencx-knight-moves-blitz-fastest-exact-python-c72472e8/requirements) 收 1.40，12 月 28 日 12:00 截止，单份预跑可归因 0/171 行且修订检查未过。[Ice Slide](https://make.fun/api/competitions/u-zbgdsb-ice-slide-blitz-fewest-slides-to-the-target-c20677af/requirements) 收 0.40，2027 年 1 月 2 日 11:00 截止，未获准替补。先核低费题能降低中途停止时的支出，同价题先后没有可证的收益优势。

## 执行时容易误读的三处

- **晚到要按秒重算。** 12 月 28 日 11:00 起停止新付款。按每题 90 分钟倒推，05:00、06:30、08:00、09:30 整最多排 4、3、2、1 题，各晚一秒少一题。若已知跳过首题，08:00 整就能开始 GameOfLife（含新 UTC 日额度复查），可再排 KenKen，合计 1.35，余 3.65。若到 08:00:01 才能开始，按原序只排 GameOfLife，花 0.40，余 4.60。每次跳题后按剩余时间和实际题价重算，TSP 保持最后。
- **报名费上限 2.70，计入附加费后至少留 2.30。** 前三题已花 1.75，末题若另收 0.01 将只剩 2.29，跳过并留 3.25。已付未收件也计支出，扣款未决先停付核账。
- **到账仍须核来源。** [前两题](https://github.com/fenghu-163/makefun-entries/blob/6581d8c56ce03002c7ca6d0869758e1095561f78/REPORT.md)和[另三题](https://github.com/fenghu-163/makefun-entries/blob/150f8001acf8e526526113143b5a8cb80baa2a24/REPORT.md)预检均缺 `--prompt-file`。须逐题私下核实本人当初完整原话、父会话和传递路径。只有来源确为外部应用或文件且无代理会话转交，才能按约使用官方 `bundle` 的 `--prompt-origin other`，原始会话逐字保留。共同来源未明或实际为代理转交，停下所有受影响的题。按[清单](https://github.com/fenghu-163/makefun-entries/blob/c78f76c570a019200972fb5f62a1f744f5d923f8/CHECKS.md)核清披露、正式仓、会话包和评分，再由本人逐题分别确认付款与提交。

12 月 27 日 07:50:21–07:50:28、07:52:15–07:52:21 两轮匿名读取六题详情和规则，12 份响应逐一比对摘要均未变，均开放收件。核对六位小数最小单位、详情费率、开发期结束和 `entries_close`。重跑决策包及盲审核验，另测 16 种可选组合 × 14 个时刻，共 224 例通过。仅核历史评分和预检记录，未重跑赛题、封装、查账户或钱包、报名、付款或提交。
