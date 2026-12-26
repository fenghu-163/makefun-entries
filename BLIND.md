# 5 USDC 参赛手册盲审 · 2026-12-27 北京时间

**CONFIRM B，仅确认核验顺序。现在可付 0/5，先保留 5.00。** 跳过 Knight，按 WeightedTile → Game of Life → KenKen Cage → TSP 逐题核。全部过关的报名费上限 **2.70**，从 5.00 留下 **2.30**，未计额外费用。到账和审核通过都不自动授权付款。Ice Slide 暂缓。

审阅了[手册 e080e5c2](https://github.com/fenghu-163/makefun-entries/blob/e080e5c2da2a800d39adef4c8a23a6e9b3233042/RUNBOOK.md)和[换项计划 03c469e8](https://github.com/fenghu-163/makefun-entries/blob/03c469e85ed2cdecf671093cb45a6a8ca807491c/PLAN.md)。派工给出了原建议。本轮独立读取平台响应、Git 对象和原始检查输出，未接触账户、钱包或参赛操作，未重跑评分或封装。**两处更新**是 TSP 多了 1 次提交，五题新预检都卡在同一个参数，见下表。

## 六题复算

[官方取证](evidence/official.json)包括逐题链接、HTTP 时间、响应摘要与完整奖档。05:31:25–05:31:35 串行获取详情及要求，05:37:30–05:37:35 再取详情，六份前后逐字节相同，当时均开放收件。单位为 USDC。表中提交含重投，付费账户单列。

|官方详情与要求|报名费|第一名|奖位|末奖|提交|付费账户|收件截止（北京）|
|---|---:|---:|---:|---:|---:|---:|---|
|[WeightedTile](https://make.fun/api/competitions/u-zbgdsb-weighted-sliding-tile-blitz-least-cost-exact-0a9dcd2b) · [要求](https://make.fun/api/competitions/u-zbgdsb-weighted-sliding-tile-blitz-least-cost-exact-0a9dcd2b/requirements)|0.40|1.90|3|0.76|17|9|2026-12-28 13:00|
|[Game of Life](https://make.fun/api/competitions/u-zbgdsb-game-of-life-sprint-fastest-sparse-and-dense-0965d356) · [要求](https://make.fun/api/competitions/u-zbgdsb-game-of-life-sprint-fastest-sparse-and-dense-0965d356/requirements)|0.40|2.10|3|0.84|15|11|2026-12-28 13:00|
|[KenKen Cage](https://make.fun/api/competitions/u-bryanphan-kenken-cage-blitz-fastest-arithmetic-grid-b0c50530) · [要求](https://make.fun/api/competitions/u-bryanphan-kenken-cage-blitz-fastest-arithmetic-grid-b0c50530/requirements)|0.95|3.15|4|2.05|28|10|2026-12-28 13:00|
|[TSP](https://make.fun/api/competitions/u-bryanphan-exact-tsp-tour-blitz-fastest-shortest-f734cedb) · [要求](https://make.fun/api/competitions/u-bryanphan-exact-tsp-tour-blitz-fastest-shortest-f734cedb/requirements)|0.95|3.76|4|2.46|**30**|14|2026-12-28 13:00|
|[Knight](https://make.fun/api/competitions/u-kiencx-knight-moves-blitz-fastest-exact-python-c72472e8) · [要求](https://make.fun/api/competitions/u-kiencx-knight-moves-blitz-fastest-exact-python-c72472e8/requirements)|1.40|5.54|5|1.34|46|12|2026-12-28 12:00|
|[Ice Slide](https://make.fun/api/competitions/u-zbgdsb-ice-slide-blitz-fewest-slides-to-the-target-c20677af) · [要求](https://make.fun/api/competitions/u-zbgdsb-ice-slide-blitz-fewest-slides-to-the-target-c20677af/requirements)|0.40|1.10|3|0.54|2|2|2027-01-02 11:00|

- TSP 最新一条于 05:26:16 收件。与手册 05:23 快照相比，29 → 30，付费账户仍为 14。逐档比对 `prizeBandsNow` 和 `payout_curve.bands`，名次连续且加总等于奖池。收件按 `entries_close`，与开发期结束、决赛开始一致。托管登记晚 30 分钟，决赛结束晚 4 小时，都不延长收件。
- 六题先要隐藏测试全过，计时入围数依表为 9、9、12、12、15、9。平台作品可占奖位且不递补。净 CPU 计时下，晚交者超过早交者须达官方 95% 置信要求。预检齐全就尽早收件。样例、人数和奖位推不出获奖率。
- **逆向检查排序。** Game of Life 比同价的 WeightedTile 各档都高。TSP 也比同价 KenKen 各档都高，当前分别多 4 个付费账户、2 次提交。优先 WeightedTile 是因已有 README 修复，TSP 靠后是为了先消除发起链和上下文疑点。若前题卡住，先处理已核清的题。这个顺序没有可证的收益优势。
- **不追加。** 原五题合计 4.10，余 0.90。Knight 最早关门，还缺写入证据。现行第五奖比报名费少 0.06，自己报名也会改变奖金。四题加 Ice 共 3.10，余 1.90。Ice 只有计划，开新题超出打磨范围，且比四题晚关 118 小时。获新授权并完成独立验收后再评估。两人付费也没有保底。

## 先查发起链，再查候选

[逐题证据](evidence/gates.json)列出完整提交、文件指纹、预检和样例输出链接。原索引 25 份本机记录的大小和 SHA-256 全部匹配，均含 Orca 派工消息，未在会话元数据直接找到父线程编号。**这只验证了索引内的记录。** 还需补查后续盲审、README 修复等真实参与者，分别追到发起人。五题最新预检均在要求 `--prompt-file` 时中止，尚未证明官方工具能完整采集。

|候选与新预检|付款前仍需查清|
|---|---|
|[WeightedTile f3f79176](https://github.com/fenghu-163/makefun-entries/blob/962d3e3e877ad70fc3835b177c9ccdd7f16f5ae7/evidence2/bundle.log)|入口与 1ef7615a 逐字节相同，徽章仍指交接仓。旧 90/98 属另一版，重核当前写入和修订。|
|[Game of Life 418984a9](https://github.com/fenghu-163/makefun-entries/blob/0f6433ef24a4b92dc9c5da879b60a2bd70221e06/evidence/bundle2.err)|旧包 126/392，按此分母至少需 118 行。缺运行记录，需核真实指令文件及系统上下文。|
|[KenKen 5dbb7e49](https://github.com/fenghu-163/makefun-entries/blob/ce930f8651365968abb499c05402ddf5ca833cfd/evidence2/kenkencage-bundle.err)|源码树 723,228 字节，其中 domains.txt 712,833 字节。本地源码通过，仍核生成记录。旧 210/270 属另一版。|
|[TSP 45df0aae](https://github.com/fenghu-163/makefun-entries/blob/ce930f8651365968abb499c05402ddf5ca833cfd/evidence2/tsp-bundle.err)|旧 195/404。核预跑、派工父链和实际上下文，裸检跳过了署名检查。|
|[Knight 2cfb95d6](https://github.com/fenghu-163/makefun-entries/blob/ca184fcaf8d630bb7963a6123d82f5b2e5b2908b/evidence/bundle.err)|旧 0/171。[仅预跑原件的检查](https://github.com/fenghu-163/makefun-entries/blob/ca184fcaf8d630bb7963a6123d82f5b2e5b2908b/evidence/preRun.json)也未过代码归属、有效修订和运行记录。完整会话尚未测，不能断言永久失败。|

1. **先核来源。** 仅由主会话在正式阶段按[官方指南](https://make.fun/skill.md)第 300、305、308–309 行，私下追到 Martin 最初发起该工作的整条原话。指定的 `--prompt-origin other` 仅在真实来源符合外部应用或文件、没有会话转交时使用，配原话文件和真实 `--prompt-via`。若实际由上级代理启动，官方指向 `handed-off`，与本次约束冲突，先停并交主会话澄清。共同上游断链则所有依赖题一起停。不得自行换标签、拿派工代原话、伪造或删改记录。
2. **再核完整性。** 按实际亲缘核全工作会话，缺失父会话由近至远补齐，最多四跳。原件保持原样，只用官方准许的脱敏与有据可查的缺口声明。不得手工封装或使用 GPG。六题 `handed_over_places=none`，手工移交无奖。若不能兼顾真实、完整和获准披露，停。
3. **核正式仓与新包。** 公共 GitHub 仓创建须晚于开赛，核归属、OSI 许可、全树纯源码 ≤1,048,576 字节、README 三枚实时徽章及链接、About 赛事网址与 makefun 主题。除 WeightedTile 外四个候选缺 README，交接仓 About 也不齐。五份根提交均缺官方时间锚。锁定最终 40 位提交后，官方预检用 JSON 核 `manifest.run` 存在、`run.missing` 为空，并逐项核上下文、层级、用量、时间窗和警告。只看退出码不够。正式包用同一提交做 `check --transcripts` 与 `grade-local --bundle`，样例全过、输出一致、失败清零。至少 5 个实质助手回合，解释计入行 ≥30%，入口有原创，同一计入文件有两条不同工具写入消息，各自首次引入的行保留至终版。换仓、换版或换包均重验。

## 今晚执行与资金晚到

**以下时段为内部留量。** 12 月 27 日 18:00 先核发起链，资金未实际可用前只查证和打磨。19:00、20:30、22:00、23:30 依序预留四个 90 分钟时段，预计次日 01:00 完成。按单核串行，避开其他评分和封装。可用内存低于 1,536 MiB 不开新重任务，低于 1,024 MiB 等待。延误后重算。

|12 月 28 日资金、授权、共同记录全部就绪的时间|到 11:00 剩余完整时段|按默认顺序全过时累计报名费|
|---|---:|---:|
|05:00 或更早|最多 4|2.70|
|05:00 后至 06:30|3|1.75|
|06:30 后至 08:00|2|0.80|
|08:00 后至 09:30|1|0.40|
|09:30 后|0|不从零启动，只收尾已备齐的题|

08:00 新 UTC 日复查实际额度。11:00 起停新付款，留两小时处理回执与已授权纠错。12:00 Knight 关闭，13:00 四题关闭。若 28 日晚才到账，原五题支出 **0**，保留 **5.00**，不自动转投。跳过某题后按实际金额另算，额外费用不能突破授权。

付款前主会话逐题重查报价、收件、资格和 `/quota`、`/entry-fee`。每题每账户只付一次，`can_submit` 与 `paid`、`due` 分开看。经确认后按授权支付并查到账，再按最终仓、提交和会话包摘要作一次性签名，有效 600 秒。超时先查已付状态和既有回执。HTTP 202 后私存凭据、提交号和回执，复查审核与 `final-entry`，明确选定版本优先，否则最新版本生效，重投可能覆盖好版本。详见[指南](https://make.fun/skill.md)第 400、457–462、682 行。

[证据方法与会话边界](evidence/NOTES.md)
