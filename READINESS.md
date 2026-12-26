# 五项付费赛提交前审计 · 2026-12-27 上海时间

**当前 0/5 可直接付款参赛。** 五份预跑档都缺官方运行记录，Knight 还缺可识别的作者行与有效修订。先查 Knight 的证据能否救回，同时优先准备 WeightedTile。不要用付费探测资格。按 12 月 27 日凌晨的日历，“明晚”是 **12 月 28 日晚**，届时五项均已截止。只有资金及授权在截止前到位，下面的顺序才有意义。

## 1. 金额与截止窗口

2026-12-27 04:14:48–04:14:57（UTC+8），逐题匿名 GET 详情、requirements 和 dev kit 清单。**04:26:03–04:26:05 再查详情**，五项均为 `open`、`acceptingSubmissions=true`。表格采用复查数值，唯一变化是 KenKen Cage 的提交数从 27 增至 28。证据 JSON 的 `detail` 保留首轮字段，`latestDetailGET` 记录复查时间、变化和最新提交数。金额单位为美元，报名费以 USDC 计，每账户每题一次。

|项目|报名费|基础 → 当时奖池|第一名|第二名起按名次排列|付奖名次|提交数|已付费账户|12 月 28 日截止|
|---|---:|---:|---:|---|---:|---:|---:|---|
|[WeightedTile](evidence/weightedtile.json)|0.40|2.00 → 3.80|**1.90**|1.14 / 0.76|3|17|9|13:00|
|[GameOfLife](evidence/gameoflife.json)|0.40|2.00 → 4.20|**2.10**|1.26 / 0.84|3|15|11|13:00|
|[KenKen Cage](evidence/kenkencage.json)|0.95|5.00 → 9.80|**3.15**|2.45 / 2.15 / 2.05|4|28|10|13:00|
|[TSP](evidence/tsp.json)|0.95|5.00 → 11.72|**3.76**|2.93 / 2.57 / 2.46|4|28|14|13:00|
|[Knight](evidence/knight.json)|1.40|7.00 → 15.40|**5.54**|3.89 / 2.72 / 1.91 / 1.34|5|45|12|**12:00**|

**五项费用 4.10，预算 5.00 留 0.90**，未计额外成本。此时五个第一名合计 16.45，五个奖池合计 44.92。即使拿到 Knight 第五名，按快照仍比报名费少 0.06。

- 从 `entryFeeUsd`、`potUsd`、`prizeBandsNow[].amountUsd`、`paidPlaces`、`submissionCount`、`entryFeePayers` 和 `deadline` 直接取数。逐项对照 `entry_fee.amount_usd`、`payout_curve.total_usd`、`bands[].usd`、`deadlines.entries_close`，各档之和均等于当时奖池。第一名已含当时分得的报名费。保留基础档、费用份额和各名次实际比例于证据 JSON，避免用四舍五入的比例倒推奖金。
- 报名费约一半进入奖池，另一半分给创建者和平台，后者不退。无参赛作品也可能不退报名费。每人默认取最后一份，或截止前指定的一份，重复提交使提交数高于参赛人数。官方机器人进入付奖名次会占位，奖金退给赞助方，后续选手不递补。未被通过者拿到的奖金也不递补给未通过者。见各题 `entry_fee.creator_note`、`if_no_entries`、YAML 的 Gate、Entries、House bots。
- 所有金额和拥挤程度只对抓取时刻成立。报名截止按服务器收件，Knight 为 `2026-12-28T04:00:00.000Z`，其余为 `2026-12-28T05:00:00.000Z`。决赛运行结束、结果公布和领奖另有时间，均不延长收件。

### 官方入口与逐题原名

以下详情链接的末段是完整 slug。各 JSON 的 `detailGET`、`requirementsGET`、`kitGET` 含全部 URL、HTTP Date 和原始响应 SHA-256。快照仅保留相关公开字段，不复制选手资料。

- Weighted Sliding Tile Blitz: Least-Cost Exact Solver
  [`u-zbgdsb-weighted-sliding-tile-blitz-least-cost-exact-0a9dcd2b`](https://make.fun/api/competitions/u-zbgdsb-weighted-sliding-tile-blitz-least-cost-exact-0a9dcd2b) · [准入与分奖](https://make.fun/api/competitions/u-zbgdsb-weighted-sliding-tile-blitz-least-cost-exact-0a9dcd2b/requirements) · [清单](https://make.fun/api/competitions/u-zbgdsb-weighted-sliding-tile-blitz-least-cost-exact-0a9dcd2b/kit?format=json) · [kit](https://make.fun/api/competitions/u-zbgdsb-weighted-sliding-tile-blitz-least-cost-exact-0a9dcd2b/kit)
- Game of Life Sprint: Fastest Sparse-and-Dense Simulator
  [`u-zbgdsb-game-of-life-sprint-fastest-sparse-and-dense-0965d356`](https://make.fun/api/competitions/u-zbgdsb-game-of-life-sprint-fastest-sparse-and-dense-0965d356) · [准入与分奖](https://make.fun/api/competitions/u-zbgdsb-game-of-life-sprint-fastest-sparse-and-dense-0965d356/requirements) · [清单](https://make.fun/api/competitions/u-zbgdsb-game-of-life-sprint-fastest-sparse-and-dense-0965d356/kit?format=json) · [kit](https://make.fun/api/competitions/u-zbgdsb-game-of-life-sprint-fastest-sparse-and-dense-0965d356/kit)
- KenKen Cage Blitz: Fastest Arithmetic Grid Solver
  [`u-bryanphan-kenken-cage-blitz-fastest-arithmetic-grid-b0c50530`](https://make.fun/api/competitions/u-bryanphan-kenken-cage-blitz-fastest-arithmetic-grid-b0c50530) · [准入与分奖](https://make.fun/api/competitions/u-bryanphan-kenken-cage-blitz-fastest-arithmetic-grid-b0c50530/requirements) · [清单](https://make.fun/api/competitions/u-bryanphan-kenken-cage-blitz-fastest-arithmetic-grid-b0c50530/kit?format=json) · [kit](https://make.fun/api/competitions/u-bryanphan-kenken-cage-blitz-fastest-arithmetic-grid-b0c50530/kit)
- Exact TSP Tour Blitz: Fastest Shortest Round-Trip
  [`u-bryanphan-exact-tsp-tour-blitz-fastest-shortest-f734cedb`](https://make.fun/api/competitions/u-bryanphan-exact-tsp-tour-blitz-fastest-shortest-f734cedb) · [准入与分奖](https://make.fun/api/competitions/u-bryanphan-exact-tsp-tour-blitz-fastest-shortest-f734cedb/requirements) · [清单](https://make.fun/api/competitions/u-bryanphan-exact-tsp-tour-blitz-fastest-shortest-f734cedb/kit?format=json) · [kit](https://make.fun/api/competitions/u-bryanphan-exact-tsp-tour-blitz-fastest-shortest-f734cedb/kit)
- Knight Moves Blitz: Fastest Exact Python Solver
  [`u-kiencx-knight-moves-blitz-fastest-exact-python-c72472e8`](https://make.fun/api/competitions/u-kiencx-knight-moves-blitz-fastest-exact-python-c72472e8) · [准入与分奖](https://make.fun/api/competitions/u-kiencx-knight-moves-blitz-fastest-exact-python-c72472e8/requirements) · [清单](https://make.fun/api/competitions/u-kiencx-knight-moves-blitz-fastest-exact-python-c72472e8/kit?format=json) · [kit](https://make.fun/api/competitions/u-kiencx-knight-moves-blitz-fastest-exact-python-c72472e8/kit)

## 2. 计分和晋级

每题用线上清单的 `bundle_sha256` 对照详情页，并逐一验算本地 `competition.yaml`、`RULES.txt`、`examples/reference/manifest.json`、`program/scorer/judge.ts`、`cli/makefun.mjs`，共 25/25 个 SHA-256 相符。下表 Y 为 YAML 的正确性、计时、入围、取件和官方机器人条款行号，R 为 RULES.txt 的 CPU 及入围条款行号。每个 JSON 另列题目时限和具体配置行号。

|项目|必须答对的内容|单文件墙钟上限|开发集比较和分值|入围席位|加赛人数 × 追加轮数|Y / R|
|---|---|---|---|---:|---|---|
|WeightedTile|每盘最小移动总价，已解 0，无解 −1|1.5 秒|lines，50 / 50|9|5 × 3|84–90 / 93、109|
|GameOfLife|第 G 代活细胞数及坐标校验和，对 2⁶⁴ 取模|1.5 秒|lines，50 / 50|9|5 × 3|90–96 / 99、115|
|KenKen Cage|每题解格按行拼接 N² 个数字|1.3 秒|tokens，34 / 33 / 33|12|6 × 1|130–136 / 109、125|
|TSP|从 0 出发恰访其余城市一次再回 0 的最小总权|最大城市数 16 / 15 / ≤14 各 1.9 / 1.0 / 0.8 秒|lines，50 / 50|12|6 × 1|129–135 / 104、120|
|Knight|逐板输出 S 到 G 最少跳数，不可达 −1|2.0 秒|lines，34 / 33 / 33|15|7 × 3|98–104 / 113、129|

1. 五题同为 `program/v1`、`gate: passed`、`cases: per-file`。Python 3.13 标准库，仓根 main.py，单 CPU、1024 MB、64 进程上限、无网络。时限计入解释器启动、读写和退出。每个文件独立运行，两个评分执行须输出相同字节，超时或崩溃失该文件。每个通过的文件贡献对应分数，全部通过才有 `passed=1`。共用 scorer 的 `judge.ts` L236 起、326–328 可核。
2. 五题各 **10 个隐藏文件必须全过**。开发集满分或开发榜 CPU 都不能保证入围。开发榜若计时，取扣空程序后的三轮中位数。决赛先取两次隐藏评分运行的平均墙钟用时，按上表最快人数选出计时选手，边界同速全进，官方和基准另计。无有效资格时间或未入围都无奖金。
3. 决赛主列为 `CPU time (µs, trimmed mean)`，取 `performance.timing.trimmed_mean_cpu_us`，越小越优。每轮跑全套，每例新单核容器，所有进程及线程的用户态与内核态 CPU 都计入，输出须与评分时一致。热身 1 轮不计，串行计时 5 轮，每轮测一次同环境空程序。每个读数减去该场空程序的 CPU 中位数，若最低净值为负则全体同量平移。丢掉最快和最慢各一轮，平均剩余 3 轮，微秒取整且半值取偶。
4. 付奖人数加 2 人进入加赛，合并主赛及加赛所有计时轮，仅各去一个极值。WeightedTile、GameOfLife、Knight 用 8 轮中的 6 轮，另两项用 6 轮中的 4 轮。晚收件者只有在单侧 95% 置信下更快才超越，证据不足时早收件者占先，完全同值先按收件时间再按较小 entry id。配置 `interval_level=0.900000000` 与规则中的单侧口径并列保留。
5. 每轮墙钟扣去启动开销（空程序墙钟中位数减其 CPU 时间），再除以 CPU。该比值在计时轮的中位数大于官方基准的 1.15 倍会被拒绝计时，排在所有计时者后。无计时基准时以其他计时者的中位数参照。本地 Windows 的 CPU 刻度和运行环境有差异，只能比较本机并排测试的候选。

## 3. 会话与候选逐题清单

[来源索引](evidence/provenance.json) 固定了 04:22:40 的 16 个远端分支头、会话文件路径、摘要、原生文件定位结果及既有离线检查记录。下列预跑分支为 `transfer-20261226-<题名小写>-prerun`，其后为 `transfer-20261227-<题名小写>-plan/build/blind`，KenKen Cage 使用 `kenkencage`。链接指向该次提交。源码列仅供定位，正式仓仍须另验。

|题名|预跑 / 规划 / 施工 / 盲审|施工结论与干净源码|旧检查认领行数，实质回合 / 有效修订|逐题阻断点|
|---|---|---|---|---|
|WeightedTile|[`6c452e88`](https://github.com/fenghu-163/makefun-entries/commit/6c452e88be34a5d3204f1f087d4c5b6451000aca) / [`9a265960`](https://github.com/fenghu-163/makefun-entries/commit/9a2659603c66035edca8e78f2afeef42842b4bfa) / [`42b82148`](https://github.com/fenghu-163/makefun-entries/commit/42b8214875cdc216fa8b87c55a76cf211d94de9f) / [`cc5492ac`](https://github.com/fenghu-163/makefun-entries/commit/cc5492ac51fe69b6ef7da91e6ba5af22919f2985)|盲审 KEEP B，`1ef7615a`|旧 A `47cad9d0` 为 90/98，12 / 3|缺运行记录。B 的源码与匿名 B 的 Git blob 相同，仍须用 B 加完整施工会话复核，不能继承 A 的比例。|
|GameOfLife|[`f8cfadd4`](https://github.com/fenghu-163/makefun-entries/commit/f8cfadd409bfdd1a7b98f0c5b852d66403dd1640) / [`c6f1af55`](https://github.com/fenghu-163/makefun-entries/commit/c6f1af5529115fcbfb4a7b7ea0f7c6cadae9d80e) / [`f8791861`](https://github.com/fenghu-163/makefun-entries/commit/f8791861e29df0f5053603669faf0da698cd3051)|保留 v2 `418984a9`|126/392，22 / 2|缺运行记录。旧包系统上下文可见度 0%，缺指令文件。32.1% 接近 30% 下限，正式仓加文件后尤其需重检。|
|KenKen Cage|[`c1733d7a`](https://github.com/fenghu-163/makefun-entries/commit/c1733d7a5f5c62100f95dbbe4e30ebe78b2b1216) / [`117962b0`](https://github.com/fenghu-163/makefun-entries/commit/117962b022df8ded1ed1c0a85ba9b2ab84ffb009) / [`2fd41ef2`](https://github.com/fenghu-163/makefun-entries/commit/2fd41ef24e4e5f3953c9ac209fa950088f9f4f41)|保留 v2 `bee1beb4`|210/270，11 / 8|缺运行记录和人类开场原话。施工分支从预跑分出，规划导出另在 plan。含表文件的整仓须核来源和大小。|
|TSP|[`4ad7a61c`](https://github.com/fenghu-163/makefun-entries/commit/4ad7a61c814cb45c2f1ed20a06c22f9cae0d8702) / [`a9c4504f`](https://github.com/fenghu-163/makefun-entries/commit/a9c4504fa5c342feb2e8e826b9dbd64dc8a0deff) / [`2a2607ce`](https://github.com/fenghu-163/makefun-entries/commit/2a2607ce55dcdc8e6c15cc9958ac96d8ccc5181c)|保留 v2 `45df0aae`|195/404，11 / 3|缺运行记录。旧导出开头被识别为派工，另缺系统上下文和指令文件。|
|Knight|[`ebf5a0e1`](https://github.com/fenghu-163/makefun-entries/commit/ebf5a0e15a3e9acdb968e9115a47614ef5a7fc06) / [`c4725e0c`](https://github.com/fenghu-163/makefun-entries/commit/c4725e0caa26d2622200ca79c99b407e3cb90c86) / [`6cbc1273`](https://github.com/fenghu-163/makefun-entries/commit/6cbc1273b1236cbc6dd375f96a8a23188b78e2e7)|保留 A，LF 版 `2cfb95d6`|0/171，10 / 0|**三项失败**，包括 `thinking_reproduces`、`thinking_revised`、`transcripts_run_record`。即使原话找回，入口仍须有作者行并能识别至少两次有效修改。|

### 旧压缩包必须隔离

五个 `transcripts.tar.gz` 都由预跑目录的自定义脚本筛选或遮盖内容后自行封装，每包仅一个 JSONL。它们没有 `manifest.run`，也无独立 `makefun-run.json`。逐个对比 Git blob 内成员与当地预跑 `session/` 副本，字节相同。各规划及继承旧包的施工分支中，包的哈希均与预跑一致。**不能把这一批旧包当作未经处理的原生日志，也不能把旧包传给正式 bundle。** 保留它们仅为查证历史。

|题名|旧包行数 / SHA-256 前 12 位|预跑目录的手工封装证据|上表离线检查文件|施工分支新增的会话视图|
|---|---|---|---|---|
|WeightedTile|501 / `08ac716bd853`|`transport.py` L132|`archive-check.json`|`evidence/build-orca.json`，施工分支未带旧包，盲审另有 `evidence/blind-orca.json`|
|GameOfLife|975 / `9862f4749fcc`|`privacy.py` L140|`check-final.json`|`evidence/build-orca.json`，继承旧包和规划视图|
|KenKen Cage|593 / `c75c63697dec`|`snapshot.py` L185|`check-latest.json`|`evidence/build/orca.json`，继承旧包|
|TSP|259 / `39878ced4445`|`export.py` L118|`check-worker.json`|`evidence/build/orca.json`，继承旧包和规划视图|
|Knight|179 / `aad7a0bc27b6`|`evidence.py` L92|`check-lf.json`|`evidence/build-orca.json`，继承旧包和规划视图|

- 五个 plan 各有 `evidence/plan-orca.json`。去重后 5 个规划、5 个施工、1 个盲审视图均为 Orca 的 `source=transcript`、`limited=true`。它们只能帮助定位工序，不能证明全量工具调用、用量、父链或 Martin 的开场原话。另四题截至快照未见远端盲审分支，后续审查、变更须纳入最终清单。
- 按报告中列出的原生 ID，只核查本机对应文件名及大小。五个预跑、五个规划、WeightedTile 施工和盲审、KenKen Cage 施工共 **13** 份能定位。另三项施工视图的 Orca ID 可见，尚未核到对应的原生 ID。文件存在不能证明未经编辑或可授权上传。真实起点、相关主会话、发起链、各工作会话的完整性及可分享范围都待核实。
- 在这些分支头未发现常见加密文件后缀或文本 PGP 密文头。现有材料能证明历史交接副本经过筛选和自行封装，无法据此认定原始会话被手删，也无法证明从未有人操作过原件。没有证据支持“所有历史材料均无污染”。本轮未动任何参赛文件、原会话或历史归档，未执行 GPG、删改会话、手工封包或官方打包。

## 4. 正式阶段只交主会话办理

逐题参考 `requirements.checks` 与 `RULES.txt`。五题按表中顺序，全量会话 / 运行记录 / 本地 check 的行号依次为 145 / 151 / 123、151 / 157 / 129、161 / 167 / 139、156 / 162 / 134、165 / 171 / 143。共用 CLI 的 `bundle --help` 可对照本机 GameOfLife 的 help-bundle.json L165–179、194–196。以下是待办，未执行正式操作。

1. **核对原话和真实来源。** 从有权使用的记录定位 Martin 发起本轮工作的那一整条逐字消息。不得用摘要、Orca 派工、续接提示或事后撰写的“原话”替代。计划中的官方 bundle 参数为 `--prompt-origin other --prompt-file <仓外逐字原文文件> --prompt-via <真实启动经过>`，只在真实来源确属 other 时采用。官方帮助将完整父链下的派工开头归为 `handed-off`，由人直接输入开场则是 `typed`。当前可见 worker 是派工启动，尚无证据支持强行标 other。若实际起点与约定冲突，交主会话先澄清，不能靠切换标记跳过校验。
2. **收齐且只用原件。** 全部参与者结束后，由顶层会话按题覆盖预跑、规划、施工、改版、审查、相关子会话及发起链。官方 `bundle --dry-run` 核范围，漏掉的原件用 `--session` 添加，父链用 `--parent-session` 由近至远逐层补至人类起点，按规则最多四链。核对记录时间在开赛至收件间（容差 60 秒）。注明真实 harness、版本、provider、model、effort、用过的 MCP、指令文件与允许分享的上下文。只用官方允许的脱敏，勿上传无权披露的内容。真正非人为的工具局限依官方 `--gap` 规则申明，不能把人工删节或缺原话包装成技术缺口。五题 `handed_over_places=none`，人工移交模式拿不到奖金。
3. **核最终仓和最终版本。** GitHub 路线核开赛后建仓、所有权、公开可读、分支可达的完整 40 位提交号、OSI 许可、三枚该题实时 README 徽章、About 的指定网站和 makefun 主题。整树 ≤1,048,576 字节，遵守纯源文件限制，移交报告、测试证据、会话档留在参赛仓外。源码包路线另有官方初始化和首次计入写作前的时间锚要求，不能假定旧仓可转换。只在最终允许的仓和版本上做本地评分与合规核验。
4. **官方工具生成后复验。** 由主会话在对应 kit 内使用官方 `node cli/makefun.mjs bundle`，仅将正式包置于参赛仓外，检查真实 `manifest.run`。再执行 `node cli/makefun.mjs check --kit . --repo <最终仓> --transcripts <官方包>`。核实至少 5 个实质助手回合、至少 30% 计入行有来源、main.py 有作者行、同一计入文件至少两次有效写入各有内容留在最终版本。另核原作、时间、用量、确定性与线上阶段检查。换提交、会话或正式包都要重验。禁止伪造、剪辑、手包、GPG 或重抄凑证据。Knight 若完整原件仍不能证明贡献，就放弃本轮或另行评估真实新构建。
5. **付款前再查。** 只在资金和具体授权都具备、上述检查可接受、剩余时间足够时，逐题重读详情、准入和清单，确认费用与总预算、最新分奖、收件状态、资格及剩余次数。每题每 UTC 日上限 5 次，可能更低，上海时间 08:00 换日。另有付费账户每题 20 份、每日请求与拒件限制。每次确认平台返回结果，避免重复操作。正式签名有效期 600 秒，须匹配实际比赛、仓库、提交和会话摘要，不能提前准备旧签名。

## 5. 时间和取舍

**时间假设 A · 12 月 27 日晚到账。** 到账前只做获准的本地完善和核查。假设 20:00 到账，距两档截止分别约 16 和 17 小时。先核 Knight 的三个失败项，给它单独的处置时间，其他合格项目不为它等待。主会话获授权后可当晚按准备情况逐项办理，争取早收件。28 日 08:00 后复查状态和选定版本。建议 10:00 前完成 Knight，11:00 前完成其余，留两小时缓冲。缓冲是计划，官方截止仍以第 1 节为准。

**时间假设 B · 12 月 28 日晚到账。** 五题全部放弃，保留 5.00。若在 28 日白天才到账，可用窗口取决于服务器状态和完整核验的时间，12:00 起排除 Knight，13:00 起全部停止。临近截止且来不及完整复验时跳过。

**若五项均合格，按 Knight → WeightedTile → KenKen Cage → GameOfLife → TSP 处理。** Knight 仅因早一小时截止提前。其余同一截止，先取已有盲审的低费题，再取付费人数较少、四名有奖的 KenKen Cage。GameOfLife 费用低，来源覆盖余量小。TSP 已付费人数最多。按此顺序累计费用 1.40 / 1.80 / 2.75 / 3.15 / 4.10。Knight 未通过时直接从 WeightedTile 开始，其余四题共 2.70，余 2.30。没有项目过关就不花钱。

**收益参考。** 真正的期望净额是各名次获奖概率与对应奖金乘积之和，再扣报名费和额外成本。没有隐藏成绩或可靠胜率。只作敏感性比较，假设现有付费账户全参赛、再加我方一人、各人各名次等可能、所有奖金均发出、无其他新增对手，按 `(当前奖池 + 报名费 × 50%) ÷ (已付费账户数 + 1) − 报名费` 粗算。按表中题序分别约 **0.000、−0.033、−0.016、−0.137、−0.162** 美元。忽略分币取整、未提交、失格、官方占位、网络费和实际实力差异。这个假设下没有一项明显正收益，不能把提交数当作独立人数，也不能把第一名金额当作预期回报。

---

本次仅做公开接口和本地历史证据核查，无报名、付款、钱包操作、参赛提交、构建或跑分。初测可用内存 2676 MiB，单核完成。脚本仅在项目内运行。附[本次 Orca 会话视图](evidence/readiness-orca.json)，由 `orca agent read --limit 100 --json` 对本次 Orca 会话 `245fda69-fe84-42a6-9ad6-0cd430e666da` 直接导出，保留 stdout 原字节。它是交接时的有限视图，不含其后的提交与回报。原生 Codex 会话 `01a2b3fb-7508-7981-8bf5-3ed36b66fa5f` 留在本机。此审计分支不含正式参赛包。
