# [盲审](../BLIND.md)的证据边界

## 官方数字

[official.json](official.json)保留 2026-12-27 匿名 GET 的网址、服务器时间、字节数、原响应 SHA-256 和复核字段。以 HTTP Date 换算北京时，按题串行获取。六题首次详情与第二次详情的原始 SHA-256 完全相同。网页访问工具未能打开赛事 API，取证采用本机直接 HTTPS GET，另核[官方指南](https://make.fun/skill.md) 1.5.397。未请求账户数据。公开响应实时变化，晚间应重取。

- 以 slug 对应题名。费在详情、题包、要求及检查阈值四处相符，金额另按 USDC 六位小数换算为最小单位。逐档核基础奖加分成为现奖、名次首尾与金额匹配要求，奖池等于基础奖总额加已计入的报名费。第一档是当时头奖。奖位以 paidPlaces 计，付费账户以 entryFeePayers 计。提交行数与去重提交号数均等于 submissionCount。公开昵称只作交叉检查。分成、对手和报名情况都可能改变，费用按可能全损评估。
- 截止核对在线详情、要求、开发与决赛交界和详情内题包。所有题的规则均载明隐藏全对、晚交超越条件和同分先收优先，详情内的 resolution.criteria 说明平台占奖不递补。按 [TSP 官方要求](https://make.fun/api/competitions/u-bryanphan-exact-tsp-tour-blitz-fastest-shortest-f734cedb/requirements)等逐题核阈值。allSix 只保留核过相同的字段，activeChecks 中的空值表示该检查生效但没有数值阈值。账号资格、款项、地区及领奖条件均未验证。
- 假设各题尚未付过、5.00 可动用、无额外支出。按分相加依次为 40、80、175、270。加 Knight 为 410，加 Ice 为 310。晚到表以 28 日 11:00 为内部目标，剩余分钟除以 90 向下取整，限制在 0–4。等待上级原件或内存恢复所耗时间另扣。实际支付以获准的扣款及实时可用额为限。

## 来源与版本

[gates.json](gates.json)给出审阅材料和五题诊断的固定 Git 链接及 SHA-256。逐份比较了候选的提交树、根提交文件名和本机旧检查的原始 JSON。WeightedTile 的 README 修复版保留旧 B 的入口与许可，二轮盲审见 inputs 中的 BLIND2.md。四个无 README 的工作副本在检查中均跳过此项。priorPublicGrade 仅记录既有公开样例日志，未经本轮复跑。latestDryRun 指向新一轮原话报错，latestDiagnostic 分开标记未带会话、旧包及 Knight 单份预跑原件。缺少正式新包时，其他跳过项不能算作检查通过。

- 原索引见[五题来源表](https://github.com/fenghu-163/makefun-entries/blob/db55bd21c0b07433640c83b08d538f4656c9502d/PROVENANCE.md)。对其中 6、5、5、5、4 份本机日志逐个比对大小、摘要和会话 ID。只汇总用户输入中的派工标记、指令标记、用量事件和元数据的直接父线程编号。没有直接编号仍可能有上级聊天。记录匹配不能证明收集无遗漏、每次用量均合规或启动来源可用。尤其要追查索引之后实际参与的会话。
- 逐题比对原五题本机 kit 清单的 bundle_sha256 与当前官方详情，同时核验清单中 RULES.txt、competition.yaml 和 CLI 的长度、摘要。五份 CLI 同版。核对其第 143832、370080 行对外部来源和代理派工的说明。第 369030–369031、369548、369578–369607 行显示预览可先返回报告，须核实运行记录和缺失项。此处没有下载新大包或运行封装命令，不能证明晚间工具未升级。

## 原样导出

[blind-orca.json](blind-orca.json)为 `orca agent read orca_session_id:7a0364fa-36a3-46a6-a23d-7dd6d83f5ace --limit 100 --json` 的标准输出原始字节。共 6,033 字节，SHA-256 为 `34aea2ad2601d95dfd482b0990f4e6bcd24cba427c034ec7009c8cd265eb73b1`。Orca 返回 `limited=true`，共 28 条，只覆盖本次审计的一段，缺早期对话和导出后的核验、推送、回报。本机原生日志未改动，未公开。该导出仅用于交接，不能代替正式会话、发起人原话或父会话。
