# 交接证据与复核方法

[回到 Martin 的手册](../RUNBOOK.md)

## 比赛资料

- [official.json](official.json) 是 2026-12-27 北京时间 05:14:52–05:15:02 的公开字段摘录。按题串行匿名 GET 详情、`/requirements` 和 `/kit?format=json`，共 18 个响应。各 `*GET` 项给出官方 URL、HTTP Date、上海时间、原响应字节数和 SHA-256。摘要对应当次响应原始字节，动态页面再查时会变化。
- [refresh.json](refresh.json) 于 05:23:29–05:23:32 再查六个详情地址。`changedDetailFields` 将新值与前一份 `detail` 所列字段逐项比较，六题均为空。**晚间仍需重查。** 按 `slug` 确认比赛，查看 `status`、`acceptingSubmissions` 和最新截止，再看下列字段。

|手册数据|主字段|复核方法|
|---|---|---|
|费|`entryFeeUsd`|与 `entry_fee.amount_usd`、`checks.entry_fee.amount_usd` 一致，USDC 有 6 位小数。`paid_total=20` 指已付账户可保留的作品数上限。|
|头奖与末名奖|`prizeBandsNow` 的首末档 `amountUsd`|核 `payout_curve.bands` 每档名次和金额，按人数乘各档金额再相加等于 `potUsd`。`baseUsd` 只含基础奖金。|
|付奖名次|`paidPlaces`|核所有分档从第 1 名连续覆盖至该数。`contenders` 是进入计时竞争的人数参数。|
|提交、付费账户|`submissionCount`、`entryFeePayers`|分别记录快照值。不能据此算独立有效对手、真实胜率或保底收益。|
|收件|`deadline` 与 `deadlines.entries_close`|逐题核开发期结束、决赛开始、kit 的 `competition.yaml` 三处时间一致。Knight 为 12 月 28 日 04:00Z，原四题 05:00Z，Ice Slide 为 2027 年 1 月 2 日 03:00Z，均加 8 小时。`escrow_deadlines.entries_deadline` 晚半小时，`final_end` 晚四小时，均不能延长收件。|

详情与 kit 的赛题包摘要一致。另逐字节核五题的 YAML、RULES.txt、官方 CLI，以及 Ice Slide 的 YAML、RULES.txt，共 17 个文件。各题 `kit.yamlLineNumbers` 和 `latestEntryLine` 可定位原文。这里的赛题包摘要标识平台发放的材料。未来参赛时，主会话另核官方工具生成的会话包摘要，两者用途不同。

[官方操作指南](https://make.fun/skill.md) 版本 1.5.397，05:20:01 读取，SHA-256 为 `0c1f576be4823ae434568c7deac9116f5cabacc7766a666b99d30bd4aa5a43f1`。第 80 行讲最终版本，第 292、457 行讲额度，第 400 行讲 202 收件后的复查，第 680–688 行讲付费。账户级数据未查询。主会话核实时注意以下情况。

- `/quota` 的 `can_submit` 与 `entry_fee.due` 分别核。六题常规上限均为每题每 UTC 日 5 份，另有账户、地区、轮次和尝试次数限制。拒绝可能消耗尝试数。以当时实际允许次数为准，机器配额重置不延长收件。
- 已结清未领奖金看 `winnings_available_usd`，代理权限为 `spend_winnings`。钱包付款如经代理需 `pay_entry_fee`，以官方报价核币种、金额、收款方、有效期、网络费用及是否由平台代付。权限不足就停止，不能替 Martin 开权限或改用另一笔钱。
- 超时先查是否已付、是否已有回执及审核状态。只能在收件开放时按规则选回自己已完成且未被检查拒收的旧作品。有明确选择时，后来重投不会自动替换已选版本。若没有选择，新作品即使表现更差也可能覆盖旧版。

## 作品版本与证据边界

[versions.json](versions.json) 的 `inputs` 列出 11 个固定报告的提交号、链接、Git 对象和 SHA-256。`cases` 按题对应原始索引、源码、旧检查和后续复核。通过 Git 对象逐文件比对五题六份候选及 WeightedTile 补 README 的第七份目录树，均与指定记录相符。只读检查没有改作品、重跑求解器、构造会话包或执行平台账户操作。

- [五题记录核查](https://github.com/fenghu-163/makefun-entries/blob/db55bd21c0b07433640c83b08d538f4656c9502d/PROVENANCE.md) 和 [Knight 替代评估](https://github.com/fenghu-163/makefun-entries/blob/37edb5c529745f0c286100340456afdd32d348f6/REPLACE.md) 给出原始阻断条件、父链与替代范围。原台账的 25 份定位须在锁版时更新。`legacyDiagnosticOnly` 只说明旧检查针对哪份源码失败，不能替其他版本证明来源。
- [Game of Life](https://github.com/fenghu-163/makefun-entries/blob/c188ef58bf36c96d5981d2bb97b0f252f852c9e5/PLAN2.md)、[KenKen Cage](https://github.com/fenghu-163/makefun-entries/blob/ecb13146340e609579109458c1950e58d297f403/PLAN2.md)、[TSP](https://github.com/fenghu-163/makefun-entries/blob/e8bd0e4d382dcbd88538d2d175454d0a4187b513/PLAN2.md) 的二轮建议均停止提速。[WeightedTile 二轮实测](https://github.com/fenghu-163/makefun-entries/blob/885cc3005deac8377cbc0ade4d32cf097a5e1bcf/REPORT.md)未达到换版标准，留 B。
- `laterDiagnosticOnly.rawEvidence` 逐个链接复核输出。Game of Life 用旧包诊断，其余三题未携带新会话包检查。四题官方预检都在核参数时中止，尚未实证官方工具能否完整采集。这些失败不能证明原件不存在，也不能用公开样例通过代替正式检查。
- [交接仓公开信息](transfer.json)只用 GitHub 公开 API 查询仓名、创建时间、可见性、主页和主题。WeightedTile 的 README 只针对该仓名通过本地检查。主会话应按每题实际仓核验徽章、About、归属、提交和会话。

## 本次规划会话

[Orca 原样导出](runbook-orca.json)为 `orca agent read orca_session_id:e49bbb5c-14d4-46dc-86cb-12e900c92f74 --limit 100 --json` 的标准输出，直接以二进制保存，无重排或增删。共 5,562 字节，SHA-256 为 `0d97f328eedb032e8875fe0110a514493cddd70d38c9624569c52cca90a23f11`。接口返回 `limited=true`，仅 27 条记录，缺开头和导出之后的核验、推送、回报。本机原生日志保持原样，未公开。该导出仅作交接，不能充作 Martin 的原话、父会话或正式比赛材料。
