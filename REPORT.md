# KenKen Cage、TSP、Knight 的参赛来源核查

2026-12-27 北京时间，覆盖 24 个交接分支的指定提交。**三题均未放行。** 已找到 14 份原生工作会话，另定位 3 次来源检查和 1 次替换调研。上游仍缺能把派工连到 Martin 原始消息的父会话、逐题核实的原话和实际发起路径。三题都没找到可用的正式运行记录。保留 KenKen B、TSP V2 供主会话继续核验，维持方案 B 跳过 Knight 和 Ice。未批准换题。

## 先看新核验结果

我分别把**未经处理的单份预跑原件**交给本题官方 `check`，对照下表锁定版本。每题只读一份原件，未封装。三次退出码均为 1。下表“失败项”只列本地返回 `fail` 的项目，另有跳过项和提交时才能查的项目。不能据此预测完整材料会通过。

|锁定版本及本地原仓|官方识别的原创行|入口原创行 / 贡献最终内容的写入消息|失败项|
|---|---:|---:|---|
|[KenKen Cage B（BN）](evidence/check-kenkencage.json) · `kenkencage-build-20261227/entry` · `5dbb7e493063e9f7e5fa08bb61a157bfbe792e64`|202/267，75.6%|173 / 8|缺运行记录|
|[TSP V2](evidence/check-tsp.json) · `tsp-astra-20261226/entry` · `45df0aaee784ab8542f81ceca970091e01ba1212`|165/404，40.8%|164 / 3|缺运行记录|
|[Knight A](evidence/check-knight.json) · `knight-astra-20261226/entry` · `2cfb95d6cd6a8dddd9660b4050ac78ad23835ddc`|0/171|0 / 未满足两次写入|缺运行记录、原创行不足、未识别到有效修订|

三次检查均有 23 个实质助手回合。诊断使用 `kt-local/kenkencage`、`kt-local/tsp`、`knight-prov/entry` 中的干净副本。原仓、检查副本、候选文件和原生日志均按提交或 SHA-256 校验。具体状态见上表链接。

- **KenKen Cage** 对应题号末段 `b0c50530`。不要取另一题 `transfer-20261226-kenken-prerun@4d03e804ea`。本题构建提交 `2fd41ef24e` 根目录的 `main.py` 仍是 A，旧检查 210/270 对应 `bee1beb4c4`。B 的依据在 `evidence/mapping.txt`，`evidence/blind/B.py` 和 `evidence/build/BN.py` 均与候选入口的 Git 对象 `16838d122d081931a0b0d0f662965be581ac93fc` 相同。其余四个候选文件在构建根目录逐一匹配。规划和构建的直接父提交同为 `c1733d7a5f`，盲审与二轮规划各自独立。仅沿构建历史回溯会漏查。重点复核原件预跑 165、172、191 行及后续编辑，构建 138、145、159、290 行，连同 `build.py` 和 `domains.txt` 的生成过程。
- **TSP** 对应 `f734cedb`。预跑交接的直接父提交就是 V2，此后规划、构建、盲审、二轮规划依次相接。根目录 `main.py`、`verify.py`、`LICENSE` 与候选一致。构建的 `evidence/blind/pair1/Y.py`、`pair2/X.py`、`pair3/X.py` 均匹配入口。旧过滤稿给出 195/404，本次原件只认 165/404。预跑重点看 88、95、294、301、331、366、374、401、513 行。旧 `tsp-astra-20261226/bundle-worker.err` 还报告工人开场、缺系统提示和指令文件，原件有相关标记，完整官方预检仍待做。
- **Knight** 对应 `c72472e8`。预跑交接是独立根提交，盲审 `999d50339e` 的根目录和 `evidence/blind/A.py` 都匹配候选入口。官方在预跑原件里只认 25 行先来自读取，另 146 行缺失。按本次分母，30% 至少要 52 行，还须有入口原创行和有效修订。核查线索在预跑 76、116、127、249、395、424、431、544、567、581 行和构建 74、126、287、407、413 行。文件名、复制命令或后写回相同内容都不能证明首次原创。四份原件合并后的结论未知，即使有 Martin 原话也仍需单独解决归属和修订问题。

## 主会话从哪里查起

Orca Run 为 `run_5706b591f0cc`，派工端为 `term_dd8452ce-6030-4912-a7d5-19485f3f30a8`。下表时间为实际派工的北京时间。列中分支统一加前缀 `transfer-`。桥日志行号指本机 Muse 与 Orca 之间的 `muse-orca-bridge/audit.ndjson`，从 1 开始计数。交接列的路径相对该提交根目录，列出新增的相关材料。后续提交继承的副本按 Git 对象去重。

|分支及提交前十位|派工时间|派工 ID|桥日志行|该阶段的交接材料|
|---|---|---|---:|---|
|20261226-kenkencage-prerun@c1733d7a5f|12-26 22:09:14|ctx_d252305797f4|10622|`transcripts.tar.gz` 旧稿|
|20261227-kenkencage-plan@117962b022|12-27 03:48:43|ctx_4cf8f9cc2769|11049|`evidence/plan-orca.json`|
|20261227-kenkencage-build@2fd41ef24e|12-27 04:09:29|ctx_9c0411592c74|11109|`evidence/build/orca.json`|
|20261227-kenkencage-blind@fddc499f52|12-27 04:29:19|ctx_5deb84707260|11189|`evidence/orca.json`，内容被截断|
|20261227-kenkencage-plan2@ecb1314634|12-27 04:49:02|ctx_7eff6283aefb|11233|`evidence/orca.json`|
|20261226-tsp-prerun@4ad7a61c81|12-26 22:09:45|ctx_82c9d0d0bd5c|10626|`transcripts.tar.gz` 旧稿|
|20261227-tsp-plan@a9c4504fa5|12-27 03:48:55|ctx_c59423ca36e5|11053|`evidence/plan-orca.json`|
|20261227-tsp-build@2a2607ce55|12-27 04:09:40|ctx_67ea0f684e1a|11113|`evidence/build/orca.json`|
|20261227-tsp-blind@05806416ae|12-27 04:29:30|ctx_56a2f36ebeaa|11193|`evidence/review/orca.json` 和同目录 `orca-progress.json`|
|20261227-tsp-plan2@e8bd0e4d38|12-27 04:49:14|ctx_8885e66c8aee|11237|`evidence/plan2/orca.json`|
|20261226-knight-prerun@ebf5a0e15a|12-26 21:50:04|ctx_58c05dcda515|10606|`transcripts.tar.gz` 旧稿|
|20261227-knight-plan@c4725e0caa|12-27 03:49:07|ctx_3eaf1c3887f2|11057|`evidence/plan-orca.json`|
|20261227-knight-build@6cbc1273b1|12-27 04:09:52|ctx_bc3f84fb5798|11117|`evidence/build-orca.json`|
|20261227-knight-blind@999d50339e|12-27 04:29:42|ctx_cc0d8ee1f83b|11197|`evidence/blind-orca.json`|

[原件索引](evidence/locators.json) 的 `titles → 题名 → nativeSessions → 阶段` 提供完整提交号、原始文件名、原生 ID、SHA-256、任务号、启动回执请求号、完成消息号及时间。完整路径为 `$env:CODEX_HOME/sessions/2026/12/26/<nativeFile>`（预跑）或 `$env:CODEX_HOME/sessions/2026/12/27/<nativeFile>`（其余）。[分支核验表](evidence/audit.json) 的 `heads → 完整分支名 → session` 可直接查原件、时间、字节数、桥日志和工具调用行号。`localGit` 给出本机可读取该提交的仓库，路径相对 `makefun-bounties`。表中每份原件都要逐项审阅其实际贡献，不能把索引当作完整性保证。

## 交接分支究竟保留了什么

**三份预跑压缩包均只含一份过滤过的 JSONL。** 只读检查了 Git 中的压缩包成员，均与各自旧目录 `<题名>-astra-20261226/session/` 中的处理稿相同，均与同名原生文件的指纹不同。没有清单、`manifest.run` 或 `makefun-run.json`。沿用这些文件的后续分支没有增加压缩包内的会话。下表的行号指处理稿，不能和原件行号混用。

|题名|唯一成员的位置和字节数|原件字节数|能从处理稿核到的提示来源|
|---|---|---:|---|
|kenkencage|包根目录，467101|1707622|第 8 行上下文已遮盖，第 12 行为遮盖过的工人开场，未在工具输出中逐行匹配到派工正文。旧脚本 `snapshot.py` 第 185 行写包。|
|tsp|`sessions/codex/`，329601|1713537|第 4 行工人开场，第 8 行只匹配到五行任务说明中的第一行。旧脚本 `export.py` 第 118 行写包。|
|knight|包根目录，280436|1734787|第 4 行工人开场，第 8 行只匹配到五行任务说明中的第一行。旧脚本 `evidence.py` 第 92 行写包。|

其余证据见 [audit.json](evidence/audit.json) 的 `legacyArchives`、`heads` 和 `orcaExportsByGitBlob`。按文件名核对全部 24 棵提交树，按 Git 对象去重后检查 172 个 `.json`，其中 168 个可解析，另外 4 个是 TSP `evidence/review/*-grade.json` 纯文本成绩。可解析文件未见顶层 `prompt.origin`、`run.prompt` 或有效 `manifest.run`。KenKen 盲审 `evidence/cold.jsonl` 和 `warm.jsonl` 各有 5040 和 195 条测量数组。21 份不同的 Orca 视图均有限制，KenKen 盲审视图明确 `contentComplete=false`。只有两份出现用户角色，分别是二次来源检查和五题冻结的 Orca 派工。未发现能核实为 Martin 原话的开场。这个范围无法排除发起端另有原件。

**后续检查另列。** 下表分支统一加 `transfer-20261227-`。工作原件和辅助检查应按实际贡献分别判断。辅助检查不能顶替开发者或上级会话。

|分支及提交|派工 ID / 桥日志行|应查看的证据|
|---|---|---|
|kenken-tsp-prov@992927a9b1|ctx_0daeaaa83fbe / 11285|`PROV-RUN.md`、`evidence/{kenkencage,tsp}-bundle.err` 先报缺 `--prompt-via`，`*-via.err` 再报缺 `--prompt-file`。|
|kenken-tsp-prov2@ce930f8651|ctx_288e1539bcd1 / 11326|`PROV2.md`、`evidence2/{kenkencage,tsp}.json`、`*-context.json`、`*-bundle.err` 和 `*-check.out`。两题预检均停在原话文件校验，未产生可用包。|
|knight-prov@ca184fcaf8|ctx_8f43bcb99d6c / 11330|`PROV-RUN.md`、`evidence/hashes.json`、`bundle.err`、`bundle.exit`、`preRun.json`、`recheck.out`（后四项同目录）。预检也缺原话文件。本机 `knight-prov/sessions/` 四份副本指纹与原件相符。|
|knight-replace@37edb5c529|ctx_ef6d01ca305f / 11241|`REPLACE.md`、`evidence/replace-orca.json` 为替换调研。未据此更换候选。|

另查 6 个同前缀的共享分支，分别为 `five-readiness@2ca01df71a`、`five-fixplan@1f89780b76`、`five-provenance@db55bd21c0`、`five-freeze@ce917318c5`、`five-runbook@e080e5c2da` 和 `five-runbook-blind@c736d06790`。原生定位起点为 `five-provenance/evidence/{kenkencage,tsp,knight}.json`（分支内路径从 `evidence/` 开始）。冻结分支中的 `evidence/{kenkencage,tsp}-trees.json` 可核候选文件。

## 上游缺口和处理顺序

1. **主会话先回查发起端。** 18 份原件中，用户角色均只出现在第 8 行的 AGENTS 上下文和第 12 行的 Orca 工人启动指令。14 份工作原件中的 13 份能在工具返回中匹配整个任务说明。通常在第 19 行，TSP 盲审在第 20 行，Knight 构建初次读取被截断，完整匹配在第 29 行。KenKen 构建只能在第 29 行按忽略空白的前段、第 24 行按后段交叉匹配，第 19 行有截断标记。这些都是派工内容，禁止拿来拼原话。
2. **用表中的时间和 ID 确认实际因果关系。** 14 份工作和 3 份后续检查的 Orca 任务、启动回执、完成消息与交接提交可连上。桥日志以同 Run、同代理、成功调用时间窗口、任务长度唯一匹配 18 次启动，标题和任务内容只显示长度，不能据此确认人类作者。Orca 的 `starter_person=owner` 也不含消息正文。Run 无协调者会话 ID。查到的派工无直接来源会话和上级派工，Codex 索引也没有相应父线程边。主会话须到真实启动侧，用 `workerStartRequestId`、`dispatch`、`task` 和时间找对应调用，沿父聊天追到人类输入。不能因共用 Run 而假定三题共用一条消息。
3. **Martin 只需补原件或授权缺口。** 主会话若已能核实原始消息，直接从原件逐字取当时发起工作的整条消息。否则请 Martin 指到那条历史消息或提供可核对的原始导出，并确认允许披露的范围。不要重述、拼接、借用事后批准或用当前派工代替。原话文件用 UTF-8，保存在私有位置，远离候选仓和交接仓。各题须确认实际路径符合指定的 `--prompt-origin other`，有真实的 `--prompt-via` 和 `--prompt-file`。无法如实表达时继续停。
4. **主会话在正式阶段才能使用官方工具。** 逐题核齐原生工作文件、后续有效改动和真正发起它们的每级父会话。漏收的父会话近到远，最多四级。不得把兄弟任务串成父链。核查系统提示、指令文件、实际模型与强度、用量、MCP、隐私和授权。原件均有基础指令与用量事件，不能单凭标记判收齐。官方预检需逐项看 `run.missing`、`manifest.run`、父会话、上下文、裁减和警告。全通过后才由获授权主会话用官方工具封装，按相同 SHA 和完整包复查。严禁手工拼包、删改原生日志、补造材料。截止为北京时间 2026-12-28，Knight 12:00，KenKen Cage、TSP 13:00。

本机规则位置为各 `<题名>-astra-20261226/kit/RULES.txt` 的开场说明及运行记录条款，KenKen 167、245 行，TSP 162、240 行，Knight 171、249 行。此报告只审本机证据，未作在线资格判定。

## 复核方式

上次未推送的 `prov-locator2-20261227/repo/evidence/` 留有 [verify.py](evidence/verify.py) 和 [locators.json](evidence/locators.json)。本次两文件按原字节沿用，已独立运行核对结果一致。新增 [audit.py](evidence/audit.py) 逐一比对远端引用、本地 Git 对象、原生会话、桥日志和只读索引。下列命令在本机项目内本报告所在仓执行，分步、单核，低于 1536 MiB 不启动新运算，低于 1024 MiB 等待。脚本依赖原目录布局和本机原件，后续追加会话、分支更新或桥日志轮转均需重新核对。

```powershell
python -B evidence/verify.py
python -B evidence/audit.py
python -B evidence/check_one.py kenkencage
python -B evidence/check_one.py tsp
python -B evidence/check_one.py knight
```

[单份原件检查脚本](evidence/check_one.py) 仅运行本地 `check --kit . --repo <干净副本> --transcripts <原生预跑文件> --json`。检查结果只保留状态、选定原因、时间和指纹，重跑时本地时钟和可用内存会变。起始可用内存 1932 MiB。未操作账户、钱包或参赛事务，未处理正式封装，未发布原始会话、指令正文或原话。
