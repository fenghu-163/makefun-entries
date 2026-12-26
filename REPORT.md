# WeightedTile 与 GameOfLife 发起记录审计

**两题保留 B，均暂停参赛。** 截至 2026-12-27 07:03 北京时间，两题能追到同一 Orca 协调端发出的两条不同派工。仍缺 Martin 真正发起工作的整条原消息、能从派工追到该消息的上游记录，以及能证明 `other` 适用的事实。两次官方预检均在要求 `--prompt-file` 时退出。没有生成新包，现有分支中也没有可用的正式运行记录。两题收件截止均为 2026-12-28 13:00 北京时间。

## 主会话先查这两个时间点

|题目|最早核到的派工时间，北京时间|Orca 派工与任务|本机桥接日志行号|原生会话索引|
|---|---|---|---|---|
|WeightedTile|12 月 26 日 22:30:33|`ctx_0e6f7b1cca52` · `task_2fd2edb45ad3`|10647|[weightedtile.json](evidence/weightedtile.json)|
|GameOfLife|12 月 26 日 22:30:47|`ctx_b5c57c27c2f5` · `task_40ac9cd86898`|10651|[gameoflife.json](evidence/gameoflife.json)|

在实际发起端按上述时间、`run_5706b591f0cc` 与派工号查找启动工具调用及其返回，继续往前查到人类消息。两次预跑已经发生在 27 日凌晨的后续优化指示之前。分别核实起点，不凭共用 Run 或相隔 14 秒认定共用一句原话。核对后续计划、施工和审查的发起链时也要检查是否换过会话。

[桥接证据](evidence/bridge.json)显示，`%APPDATA%/orca/orchestration.db` 中的协调句柄匹配本机 `muse-orca-bridge/coordinator.json`。本轮核对的 28 条派工均缺 `creator_orca_session_id` 与 `creator_dispatch_id`，Run 也缺协调会话 ID。桥接目录默认在 `~/.config/muse-orca-bridge/`，若设置了 `MUSE_ORCA_CONFIG_DIR` 则用实际位置。`audit.ndjson` 的对应 `worker_start` 只保留标题与任务的长度。行号依据同一 Run、代理、派工时段和任务长度关联，不能凭它认定人类作者。对应 Codex 线程也没有提供原生父线程。以上字段空缺不能证明没有父聊天。本机默认 `~/agents/` 与 `~/workspace/system/system_prompt.md` 未见，其他主机或云端记录仍需由主会话查明。

## 分支中实际保留的材料

[分支清单](evidence/branches.json)按分支给出完整 40 位提交、根树和文件 blob。下表将两条预跑分支的前缀 `transfer-20261226-`、其余分支的 `transfer-20261227-` 省略。行号以 1 起算，JSON 数组以 0 起算。表中路径均相对所列提交。每题索引提供 `native.localPath`、完整 SHA-256、字节数、用户消息类型、派工结果行、工具版本及先前快照对照。原生路径中的 `$CODEX_HOME` 在 PowerShell 对应 `$env:CODEX_HOME`。原件只在本地核对。

### WeightedTile

|分支后缀|提交|会话与检查线索|
|---|---|---|
|weightedtile-prerun|`6c452e88`|`REPORT.md` 51–55 行、`transcripts.tar.gz`，同一旧包也见于 plan|
|weightedtile-plan|`9a265960`|`evidence/plan-orca.json`，仅一条用户栏记录，是 Orca 邮件通知|
|weightedtile-build|`42b82148`|`evidence/build-orca.json`、`evidence/blind/B.py`|
|weightedtile-blind|`cc5492ac`|`evidence/blind-orca.json`|
|weightedtile-plan2|`f55e6288`|`evidence/plan2-orca.json`|
|weightedtile-build2|`885cc300`|根目录 `build2-orca.json`、`blind/B/main.py`|
|weightedtile-blind2|`38b88c14`|`evidence/blind2-orca.json`、`evidence/blobs.json`，派工 `ctx_a6e86e33680c`|
|weightedtile-prov|`4cb07e4f`|`PROV-RUN.md`、`evidence/sessions.sha256`、`evidence/bundle.err`、`evidence/recheck.out`|
|weightedtile-prov2|`962d3e3e`|`PROV2.md`、`evidence2/sessions.sha256`、`evidence2/bundle.log`、`evidence2/check.log`、`evidence2/missing.log`|
|weightedtile-freeze3|`714b28fa`|`FREEZE3.md`、`evidence/verification.json`、`evidence/f3f79176.json`，后续核验，无会话原件|

- **旧包只含一个文件** `rollout-2026-12-26T22-30-37-01a2b2c2-be13-7ca1-8955-9b3161d797b3.jsonl`。筛选稿 501 行、438,699 字节，原件 622 行、1,483,768 字节。第 8 行为遮盖后的指令环境，第 12 行的派工号也已遮盖。第 19 行仅留下派工说明片段，能匹配开头，缺结尾。原件第 12 行可核派工号，第 19 行可核完整派工说明。两者均未提供可归属给 Martin 的原始开场。旧检查 `weightedtile-astra-20261226/archive-check.json` 失败项为 `transcripts_run_record`，90/98 只对应旧 A `47cad9d0`。
- **两份清单有时间差。** 第一轮实际预检用了前六份，第 7 行是当时尚在进行的 README 修复，359,390 字节。第二轮第 7 行已更新为 397,089 字节，第 8 行仍是进行中的 prov2 快照，226,807 字节，结束后原件为 276,005 字节。两处旧哈希均精确匹配对应原件前缀。第二轮八项漏了较早的 blind2，后续又有 freeze3。已核 10 份完成记录。另列 freeze2 `ctx_17ffff0bf24a`，当时未见取单时间、完成回报和远端交接，不能据此算作完成或认定参与。
- **核 B 用** `weightedtile-prov/entry` 的 `f3f79176e1054db55bf61be0a636e854e2595341`，可从 `962d3e3e~2` 定位。它仅为 `1ef7615ae10a02eae17c5dafa1261fd01428e729` 添加 README。两版的 `main.py` 同为 4,056 字节，blob `ca94d5e9`。旧施工目录 `weightedtile-build-20261227/entry` 仍指 A。预跑原件第 175、232、299 行可查写入，施工原件第 320、331、334 行可查标签版本，第 464、467 行可查保留 B，prov 原件第 101、103 行可查 README。当前裸检失败项为 `transcripts_present`，缺包路径的另一次检查直接报文件不存在。

### GameOfLife

|分支后缀|提交|会话与检查线索|
|---|---|---|
|gameoflife-prerun|`f8cfadd4`|`REPORT.md` 64–74 行、`transcripts.tar.gz`，相同旧包也见于 plan 和 build|
|gameoflife-plan|`c6f1af55`|`evidence/plan-orca.json`|
|gameoflife-build|`f8791861`|`evidence/build-orca.json`、`evidence/blind/B.py`，另继承 plan 视图|
|gameoflife-blind|`350846ab`|`evidence/blind-orca.json`、`blind/B.py`|
|gameoflife-plan2|`c188ef58`|`evidence/plan2-orca.json`，另继承 blind 视图|
|gameoflife-prov|`629a3ab4`|`PROV-RUN.md`、`evidence/worker.json`、`evidence/bundle.err`、`evidence/results.json`|
|gameoflife-prov2|`0f6433ef`|`PROV2.md`、`evidence/worker2.json`、`evidence/bundle2.err`、`evidence/results2.json`，另继承第一轮材料|

- **旧包只含** `sessions/codex/rollout-2026-12-26T22-30-50-01a2b2c2-f35d-7b32-9499-87527500f3c1.jsonl`。筛选稿 975 行、1,137,039 字节，原件 1,068 行、2,168,149 字节。第 8 行环境经过遮盖。第 12 行保留派工号，第 19 行派工说明首尾可匹配，内容有遮盖。旧 `gameoflife-astra-20261226/bundle-final.err` 报系统提示可见 0% 且未收指令文件。`check-final.json` 的 126/392 及两次写入仅供诊断，`transcripts_run_record` 失败。
- **五个原件哈希均匹配。** `evidence/results2.json#/sessions` 下标 0–4 依次是预跑、计划、施工、二轮计划、盲审。另找到两轮来源检查的本机原件，合计 7 份完成记录。`worker.json` 和 `worker2.json` 的 `result.entries[0]` 分别只有启动指令 `ctx_852b18c41643`、`ctx_78d1ab643b90`。第一轮缺 `--prompt-via`，第二轮带上该说明与 `--context` 后停在 `--prompt-file`。仍不能据此认定系统上下文通过。
- **核 B 用** `gameoflife-prov2-20261227/entryLF` 的 `418984a9338689f64f93752d1ae0a12ef27a5adf`。这条提交不在本次 24 个分支的可达历史中。预跑和施工分支根目录的 `main.py`、`verify.py`、`LICENSE` 可逐文件对照本地原仓，入口 7,584 字节，blob `59fb5bd7`。保留原仓和 LF 字节。预跑原件第 186 行可查入口及许可，第 308、318、425 行可查改版，第 219、411、773、826、952、956 行可查验证器及最终提交。后续施工比较保留了原来的 B。

## 正式阶段需要的原件和决定

1. **主会话先取证。** 找到发起端的真实父聊天和启动调用，核实是否还有更上游的会话、定时配置或文件。只在缺原件或授权不明时，请 Martin 指向当时那一条完整消息或提供可核对的原始记录，并确认披露范围。主会话逐字取原文，私存为两个 Git 仓之外的 UTF-8 文件。不要求重述，不拼接消息，不从时间、派工、预算描述、后续批准或本报告拟写。
2. **核明来源再使用指定的 `--prompt-origin other`。** 该路径用于由其他应用或文件带入、没有会话转交的真实原话。还要 `--prompt-file` 和真实的单行 `--prompt-via`，上限分别为 100,000 和 300 个 JS 字符单位。若查明确由另一代理会话转交，工具说明指向 `handed-off`。本人直接开场或由调度启动也有相应来源。与指定路线冲突就暂停并交主会话解决，不能自行改标签或沿用预检中的 via 来推定来源。
3. **核全会话和上下文。** 完结后按实际贡献复查本题、共享工作和新增会话。保留参与建设的完整原生日志及其家族。仅启动的父聊天由官方工具自动收取，遗漏的真实链接用 `--parent-session` 从最近一级起补到原话处，最多四跳。避免把平行工作者串成父子，或照搬 GameOfLife 旧示例把所有父聊天当作普通 `--session`。缺失的上游不得靠 `--gap`、摘要或重建填补。若实际主端是 Muse，应在该端核它真实保存的会话、用量与适用的系统指令要求，桥接审计日志不具备这些内容。
4. **逐项确认授权和可核验性。** 17 份已完成的单题日志均含基础指令、用量事件、与本机 `$CODEX_HOME/AGENTS.md` 去首尾空白后相符的文字和编排技能路径。核实当时生效的技能、其他指令文件、系统提示、harness 与版本、provider、模型、effort、用过的 MCP 和时间窗。缺收的真实指令文件用 `--context`。只用获准的官方脱敏。原件不改，不手删、不手包、不用 GPG。不能完整且获准披露就停。
5. **主会话获准后逐题执行。** 先核正式仓、归属、README 与最终 SHA。只用官方 `bundle --dry-run --json`，检查 `manifest.run`、`run.record`、空的 `run.missing`、父链、参与者、指令、用量、警告及删减。预检可能先返回报告，退出 0 仍需看内容。材料完整后才可另行获准生成正式包，以同一提交和包运行 `check --transcripts`、`grade-local --bundle`。复核至少 5 个实质助手回合、计入行 ≥30%、入口有原创、同一计入文件有两条有效且保留到终版的不同写入。旧成绩与上面的行号不能证明过关。

## 可复核范围

- 06:57:23 北京时间固定 24 个相关远端分支，检查 35 个可达提交、326 个不同 blob。发现 2 种旧压缩包、18 份不同 Orca 视图，后者全部 `limited=true`。未检出完整原生 JSONL 文件、正式 `manifest.run`、独立 `makefun-run/1`、可核实的人类开场或完整父聊天。此范围不包括未推送的其他仓和外部主聊天。文件名 `42b82148:evidence/blind/original.json` 对应计时数据。
- [共享核验索引](evidence/shared.json)另列 7 份完成记录及未封闭线索。共同材料依次可查 `2ca01df7:evidence/provenance.json`、`1f89780b:evidence/versions.json`（两题分别 5、3 项）、`db55bd21:evidence/{weightedtile,gameoflife}.json` 的 `nativeLocatorsOnly`（6、5 项）、`c736d067:evidence/gates.json`、`ce917318:evidence/weightedtile-trees.json`、`c115dd21:evidence/replay.json`。索引记录只作定位，不自动决定每题应带哪些会话。前一任务的 `transfer-20261227-prov-locator1` 未见远端提交，先沿用其本地三份部分结果，逐项核对了 16 个原件指纹，再补查后续记录。
- [源码与工具定位](evidence/sources.json)列出本地 Git 历史及原件行号。两套本机 `kit/RULES.txt` 见 WeightedTile 145、151–152 行及 GameOfLife 151、157–158 行。两套 CLI 哈希一致，见 `cli/makefun.mjs` 143314–143320、143832、368390–368415、369606–369607、370080 行。对应摘录在 `db55bd21:evidence/kit-lines.txt` 与 `evidence/origin.txt`，后者是工具说明。
- [独立预检结果](evidence/dry-run.json)沿用两次 PROV2 的 8/5 项输入及已记录的 via，仅复现缺参错误。使用独立环境、单核串行，不指定输出路径，不提供虚构原话。两次均退出 1，标准输出 0 字节，错误输出各 145 字节，和旧诊断一致。首测可用内存 1,979 MiB，预检前分别为 1,695、1,644 MiB。未跑正式封装、评分、报名、支付或参赛提交，未访问钱包。
- [只读复核脚本](evidence/verify.py)在本机报告仓执行 `python -B evidence/verify.py --local ../..` 已验证 Git 对象、24 份已完成日志的指纹和两个干净入口仓。其他机器可省略 `--local ../..`，用 `--git-dir` 指向已持有前述 24 个分支历史的 Git 仓。若指纹改变，先核续聊与新增工作，保留原件。
