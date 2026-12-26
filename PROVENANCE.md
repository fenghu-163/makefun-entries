# 五题参赛记录修复单

**当前 0/5 放行。** 北京时间 2026 年 12 月 27 日晚，先让主会话核清谁启动了每条施工链。能核实的依次处理 WeightedTile、GameOfLife、KenKen Cage。TSP 备选，Knight 建议退出。若五题共用的发起链断了，五题一起停。资金到账、程序跑得快、离线拿满分都不能补齐这段记录。

本单接续 [FIXPLAN 1f89780b](https://github.com/fenghu-163/makefun-entries/blob/1f89780b76f1581067cb539226b5b284541906c0/FIXPLAN.md)。链接中的旧检查都来自筛选后手工封装的历史副本。五份均缺 `transcripts_run_record`。原地保留这些副本，不能把它们、`session/` 的处理稿、Orca 局部视图、交接分支或本文放进正式材料。

## 第一道检查交给主会话

1. **先沿派工记录找人类起点，共用预算 20–35 分钟。** 打开每题索引的 `nativeLocatorsOnly`，用 `workerBriefDispatchIds` 和时间对应主会话发出该任务的工具调用及返回值，继续向上找到 Martin 真正启动该项工作的整条消息。逐题记下原始消息位置、启动路径、各级父会话和参与者。共用一个 Orca Run 不能证明五题同用一句话。工具代发的派工、后来的确认、转述、摘要和用来查任务的命令均不能代替原话。
2. **Martin 只需解决原件或授权缺口，预计 5–10 分钟。** 若原话确已可取且授权明确，沿用。缺原件时请 Martin 指到原消息或提供可核对的原始记录，并确认允许披露的范围。主会话从原件逐字取那一条完整消息，在参赛仓和交接仓外保存 UTF-8 文件。不要要求重新说一遍，不拼接多条，不公开原文。若从云端主聊天启动，回到实际启动端取其原始会话。只有终端句柄、Orca 任务号或父链摘要仍然缺证。
3. **确认来源后才能走约定的 `other` 路线。** `other` 适用于原话经其他应用或文件传入、没有会话转交等可证情形。主会话须如实写明途径。若实际是另一代理发起，kit 的 worker 说明指向 `handed-off`。若本人直接开场或由定时任务发起，则分别是 `typed` 或 `scheduled`。这与本次指定的 `other` 不符时，主会话先澄清，未解决就停。不得靠指定 `other` 绕开父链。已记录的工作会话全部有 Orca worker 标记，不能据此断定 `other` 成立。
4. **原件与权限同时过关。** 每个真正参与的会话都要整份，包括预跑、规划、施工、盲审、后续改版、实质参与的主会话和子会话。先等相关工作结束，再核最新原件和实际依赖。仅发起的父聊天按父链携带，参与编写的也要计入施工。原始文件不改，不手删，不补写，不用 GPG，不手工封包。只用官方脱敏处理允许遮盖的个人信息，不能掩掉源码、命令、工具输出或推理。若原件带有无权分享的内容且官方工具无法兼顾完整和保密，停止该题，不上传。

## 每题要交什么

下表每行都还缺上面的原话与完整发起链、核验过的正式 GitHub 仓、新的官方 `manifest.run`、同一版本的 `check` 和评分结果。**施工者**给出已冻结的源码和写入、运行、修订记录位置，**主会话**核原件、确认候选、准备正式仓并运行官方流程。表内分钟数只算专项排查。题名链接中有完整 40 位提交号、原始目录、逐文件 Git blob 与 SHA-256、旧报错文件和会话原件定位。

|候选及结论|施工者要补的证据|主会话的放行条件|
|---|---|---|
|[WeightedTile](evidence/weightedtile.json) 先修 B `1ef7615a`，5,139 B|5–10 分钟。锁 `main.py` 4,056 B，blob `ca94d5e9`，另带 LICENSE。取指定提交，施工目录曾指向 A。二轮[报告](https://github.com/fenghu-163/makefun-entries/blob/885cc3005deac8377cbc0ade4d32cf097a5e1bcf/REPORT.md)仍留 B，实验 A 4,305 B 弃用。给出 B 的首次写入及修订位置。|5–10 分钟。`bundle-try.err` 缺原话。补盲审、二次规划、第二轮施工及相关家族。`archive-check.json` 的 90/98、12 回合、3 写入属于旧 A `47cad9d0`。B 要重新证明 ≥30%、入口原创和两次有效写入。缺任一项就跳过。|
|[GameOfLife](evidence/gameoflife.json) 有条件保留 B/v2 `418984a9`，17,341 B|5 分钟。核 `main.py` 7,584 B、`verify.py` 和 LICENSE 的原始写入，找出施工时生效的具体指令文件。|10–15 分钟。`bundle-final.err` 报系统提示可见 0% 且无指令文件。回到原生日志，核工具是否识别内置上下文，补实际使用的指令文件。`check-final.json` 旧值 126/392、22 回合、2 写入。若分子不变，420 行刚好 30%，421 行即失败。按最终计入行重验，勿为比例删记录。|
|[KenKen Cage](evidence/kenkencage.json) 先核 B/BN `5dbb7e49`，A/v2 `bee1beb4` 可退|10–15 分钟。两版都含 `.gitattributes`、LICENSE、`build.py`、`domains.txt` 712,833 B、`main.py`。补表生成工具调用、重建一致性和纯文本证据，核 `entry_source`。B 入口 7,942 B，整树 723,228 B，余 325,348 B。A 入口 8,076 B，整树 723,362 B，余 325,214 B。|5–10 分钟。`bundle-result.err` 缺原话。另取规划 `117962b0` 的原件，不能只沿施工 Git 历史找。`check-latest.json` 的 210/270、11 回合、8 写入只属 A。B 必须在新包下重验。两版换用时从头核仓与包。|
|[TSP](evidence/tsp.json) 备选 B/A/A `45df0aae`，16,571 B|5 分钟。核 `main.py` 10,547 B、`verify.py`、LICENSE。匿名 `1Y = 2X = 3X`，同一 blob `1399efcc`。定位工具首次写入、改动和运行记录。|10–15 分钟。`bundle-worker.err` 同时报 worker 指令开头、无系统提示、无指令文件。追到实际父聊天，逐项补证。`check-worker.json` 的 195/404、11 回合、3 写入仅供诊断。上下文和来源任一仍不明就退出。|
|[Knight](evidence/knight.json) 默认退出，例外才复核 A/LF `2cfb95d6`，8,159 B|10 分钟。只核 `main.py` 与 LICENSE 的原始写入过程。盲审留 A 只解决版本选择。`check-lf.json` 为 0/171、10 回合、0 写入，25 行先见于读取结果、146 行未找到。|10–15 分钟。`bundle-lf.err` 缺原话。除运行记录外还要消除 `thinking_reproduces`、`thinking_revised`。分母仍为 171 时至少 52 行有据，入口至少 1 行原创，还须两条不同的有效写入。找不到原始写入就退出，不能重抄补痕迹。|

**KenKen 的版本选择有变化。** [施工报告](https://github.com/fenghu-163/makefun-entries/blob/2fd41ef24e4e5f3953c9ac209fa950088f9f4f41/REPORT.md)和 FIXPLAN 留 A。[盲审](https://github.com/fenghu-163/makefun-entries/blob/fddc499f52fb993e7be10a4ca1c18874a3288f5b/BLIND.md)因实现更简单留 B。[映射原件](https://github.com/fenghu-163/makefun-entries/blob/2fd41ef24e4e5f3953c9ac209fa950088f9f4f41/evidence/mapping.txt)与两份 Git 树核对后确认只差 `main.py`。我的建议是先查 B 的记录，若不能独立过关，才回到有完整证据的 A。没有证据证明 B 稳定更快。不能混用两版证据。

## 官方工具怎样要求原话

五题本地 `RULES.txt` 对应行依表序为 151、157、167、162、171，已逐字比对。[原话与父链完整原段](evidence/origin.txt)另存。以下三处原句保留英文，方便核查。这里只引用工具说明，未提供或代拟 Martin 的文字。

```text
The prompt is the opening prompt of the person you work for, word for word: never a summary, and never an agent's hand-off or brief.

Otherwise pass the person's words in a file with --prompt-file <file>, say how they reached you with --prompt-origin typed|scheduled|handed-off|other and, unless they were typed, say in one line what started the run with --prompt-via "<what started it>".
```

`cli/makefun.mjs` 第 143832 行对 `other` 的原文如下。

```text
a prompt the person typed into no session the upload can carry, written in another app or handed over as a file, was handed off by no session: pass it with --prompt-file, --prompt-origin other and a --prompt-via line saying where it came from
```

[CLI 源码摘录](evidence/kit-lines.txt)同时给出 worker 路径、父链检查和预检返回顺序。五套 CLI 同一 SHA-256，kit level 231。`--prompt-file` 非空，上限 100,000 个 JS 字符单位。`--prompt-via` 真实说明启动经过，单行、非空、最多 300 个单位。工具自动发现不足时，用 `--parent-session` 依次补最近父会话到人类发起端，最多四跳，不得重复、跳级或拿无关会话代替。多条并行支线要分别核源，不能串成虚假上下级。若实际链无法由官方工具忠实携带，停下交主会话判定。

## 正式 Git 与记录分开准备

- **GitHub 路线。** 五题六份候选均缺 README，且各自首提交都没有 `.makefun/freshness.json`。现有历史无法走要求从官方 init 开始并在首次写入前见证锚点的源码包路线，不能事后补锚。主会话按题复核公开仓在 `opensAt` 后建立、归属为已关联的 GitHub 登录名或按规则从首提交带有效 `.makefun/owner.json`、OSI 许可、仓可公开且能抓取最终 40 位提交。未经授权不发布。
- **逐文件验收。** 以索引 `candidates` 为准核源文件和 LICENSE。正式仓用对应 `requirements.file` 内 `how_to_submit.readme_template`，换实值并确保 GitHub 实际显示的 README 有本题三个实时图片徽章（赛事、该仓 rank、该仓 reward）及 make.fun 链接。查 `.github/`、根、`docs/` 优先级和占位符。About 网址用索引 `requirements.homepage`，主题有 `makefun`。加元数据后记下新提交，检查全树 ≤1,048,576 B、UTF-8 源文本、无密钥、无交接档、禁用文件或编译物。
- **主会话备齐运行信息。** 每个顶层会话核 harness、版本、provider、实际模型 ID、effort、用量和用过的 MCP。优先让工具从记录读取，缺项才据原证据补对应参数。实际使用的 MCP 用原名及 URL 或启动命令，只有真正内置的服务才记 builtin，不带凭据。核系统提示是否以 `in-session` 识别，确需补充且可披露才用真实 `--system-prompt`。指令文件未自动收齐时逐个 `--context` 补入。不能假设 `--instructions none` 或 `--mcp none`，不得用空文件、占位文本或派工说明替代。
- **缺项怎么处理。** 只对官方支持且工具确实无法携带的情况据实声明 `--gap`，例如确实看不到也未记录的系统提示。原件已有内容时不能用 gap 隐藏它。缺人类原话、手动删节、希望父会话保密都不能这样处理。五题 `handed_over_places=none`，人工移交记录无获奖资格。未满足获奖条件就停止。

## 可复核的命令

**现在可做的只读检查。** 在 `makefun-bounties` 根目录打开 PowerShell，`$Title` 取 `weightedtile`、`gameoflife`、`kenkencage`、`tsp`、`knight`。KenKen 默认指盲 B。复核 A 时显式换 `$Choice = 'fixplan'`。本段只读本地 Git、会话指纹和 kit，不运行参赛程序。

```powershell
$ErrorActionPreference = 'Stop'
$Title = 'weightedtile'
$Choice = if ($Title -eq 'kenkencage') { 'blindB' } else { 'fixplan' }
$Root = (Get-Location).Path
$Index = Get-Content -Raw -Encoding UTF8 "five-provenance-20261227/repo/evidence/$Title.json" | ConvertFrom-Json
$Kit = Join-Path $Root $Index.kit.folder
$Source = Join-Path $Root $Index.candidates.$Choice.folder
$Base = $Index.candidates.$Choice.commit
git -C $Source ls-tree -rl $Base
if ($LASTEXITCODE) { throw 'Missing candidate' }
foreach ($f in $Index.candidates.$Choice.files.PSObject.Properties) {
    $blob = git -C $Source rev-parse "$Base`:$($f.Name)"
    if ($LASTEXITCODE -or $blob -ne $f.Value.gitBlob) { throw $f.Name }
}
foreach ($f in $Index.kit.fileChecks.PSObject.Properties) {
    if ((Get-FileHash -LiteralPath (Join-Path $Kit $f.Name) -Algorithm SHA256).Hash -ne $f.Value) { throw $f.Name }
}
$Known = foreach ($item in $Index.nativeLocatorsOnly.PSObject.Properties) {
    $r = $item.Value
    $day = $r.nativeFile.Substring(8,10).Replace('-','/')
    $file = Join-Path $env:CODEX_HOME "sessions/$day/$($r.nativeFile)"
    $stream = [IO.File]::Open($file,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::ReadWrite)
    try {
        $digest = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash
        if ($digest -ne $r.sha256 -or $stream.Length -ne $r.bytes) { throw $r.nativeId }
    } finally { $stream.Dispose() }
    $file
}
$Known.Count
```

指纹变化可能来自正常续聊。停下核对新增工作、版本与时间，更新本地核对表后再查，绝不能把原件改回索引状态。`$Known` 是检索起点，需对照派工、父链、实际操作补查后续会话。`orca orchestration worker-show --dispatch <索引中的ID> --full --json` 可核派工状态，不能充当父会话。

**晚间仅主会话执行的官方预检。** 一次一题，在独立 PowerShell 进程内运行。先按真实资料设置下表变量，用绝对路径，保证临时目录在项目内且不在参赛 Git 树内。不得把原话、完整 JSON、上下文或记录写入交接仓或公开日志。未能证实 `other` 的题在这里停止。

|变量|必须对应的实物|
|---|---|
|`$Repo`、`$Final`、`$Scratch`|授权后的最终干净仓、其 HEAD 的 40 位 SHA、项目内已存在的私有临时目录|
|`$Sessions`、`$Parents`|逐题核全的所有原生工作文件列表、自动发现漏掉的父链文件列表（近到远）。只在已核齐所有工作记录后才可按下面方式限定发现范围|
|`$Words`、`$Via`|仓外 Martin 原话文件、一行真实启动说明。仅主会话从真实凭据取得|
|`$ContextFiles`、`$Extra`|漏收的真实指令文件数组，及其余必要的官方参数数组，如已授权的 `--system-prompt`、`--redact-file`、真实 `--effort` 或 MCP 声明。无补项时数组取 `@()`|
|`$Out`|正式阶段才用的、参赛仓与交接仓外的全新绝对文件名，每次独立保存|

```powershell
function Assert-AvailableMemory {
    $m = [math]::Floor((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1024)
    if ($m -lt 1024) { throw 'Wait. Under 1024 MiB' }
    if ($m -lt 1536) { throw 'Read-only work only. Under 1536 MiB' }
}
Assert-AvailableMemory
if (!$Repo -or !$Scratch -or !$Words -or !$Via -or !$Sessions -or $Final -notmatch '^[a-f0-9]{40}$') { throw 'Incomplete inputs' }
if (@($Known | Where-Object { $_ -notin $Sessions }).Count) { throw 'Reconcile the session list' }
if ($Via.Length -gt 300 -or $Via -match '[\r\n]' -or @($Parents).Count -gt 4) { throw 'Review provenance' }
if (!(Test-Path -LiteralPath $Scratch -PathType Container)) { throw 'Missing project scratch directory' }
$env:TEMP = $env:TMP = $Scratch
$shellProcess = Get-Process -Id $PID
$allowedMask = $shellProcess.ProcessorAffinity.ToInt64()
$shellProcess.ProcessorAffinity = [IntPtr]($allowedMask -band (-$allowedMask))
$env:UV_THREADPOOL_SIZE = '1'
$env:NODE_OPTIONS = '--v8-pool-size=1'
$env:PATH = (Join-Path $Root "$Title-astra-20261226/bin") + ';' + $env:PATH
$headSha = git -C $Repo rev-parse HEAD
if ($LASTEXITCODE -or $headSha -ne $Final) { throw 'Wrong commit' }
$changes = git -C $Repo status --porcelain
if ($LASTEXITCODE -or $changes) { throw 'Check working tree' }
foreach ($f in $Index.candidates.$Choice.files.PSObject.Properties) {
    $oid = git -C $Repo rev-parse "$Final`:$($f.Name)"
    if ($LASTEXITCODE -or $oid -ne $f.Value.gitBlob) { throw $f.Name }
}
git -C $Repo ls-tree -rl $Final
if ($LASTEXITCODE) { throw 'Check final tree' }
Set-Location -LiteralPath $Kit
$Options = @('--repo',$Repo,'--no-discover','--prompt-origin','other','--prompt-file',$Words,'--prompt-via',$Via)
foreach ($f in $Sessions) { $Options += @('--session',$f) }
foreach ($f in $Parents) { $Options += @('--parent-session',$f) }
foreach ($f in $ContextFiles) { $Options += @('--context',$f) }
$Options += @($Extra)
$raw = & node cli/makefun.mjs bundle @Options --dry-run --json
if ($LASTEXITCODE -or !$raw) { throw 'Dry-run failed' }
$dry = ($raw -join [Environment]::NewLine) | ConvertFrom-Json
$dry.run.missing | Select-Object part
if (!$dry.run.record -or !$dry.manifest.run -or @($dry.run.missing).Count -or $dry.manifest.run.prompt.origin -ne 'other') { throw 'Run record incomplete' }
$dry.sessions | Select-Object path,collected_by,turns,dropped_lines
$dry.context | Select-Object kind,scope
$dry.manifest.context_sessions | Select-Object role,path
```

**预检不能只看退出码。** CLI 第 369606 行先返回预检报告，第 369607 行才在正式写包时拒绝缺项。检查 `run.missing` 为空、`manifest.run` 存在、原话与途径对应、系统提示和指令已收、用量与 MCP 可核。逐个核 `sessions`、`context_sessions`、`context`、`warnings`、`redactions` 及 `dropped_lines`。如有无关会话、未解释的裁减、隐私风险或漏收，停下核源。`--no-discover` 限制目录扫描，仍带家族，不能用来漏掉相关工作。可先在私有环境移除该选项做一次发现预检，核对范围，保留自动家族发现。任何预检都不能代替正式封装和检查。

**预检和人工核对都通过后，只有获授权的主会话才可执行以下步骤。** 保持上段同一 shell、工作目录、参数和原件。正式封装与评分分开排队，单核运行，避开其他跑分及打包时段。此处仅列未来命令，省略所有账户、签名、付款和上传操作。

```powershell
Assert-AvailableMemory
if (!$Out -or (Test-Path -LiteralPath $Out)) { throw 'Choose a new private destination' }
$report = & node cli/makefun.mjs bundle @Options --out $Out --json
if ($LASTEXITCODE -or !$report) { throw 'Official bundle failed' }
$made = ($report -join [Environment]::NewLine) | ConvertFrom-Json
if (!$made.manifest.run -or @($made.run.missing).Count -or $made.manifest.run.prompt.origin -ne 'other') { throw 'Inspect manifest.run' }
if ((Get-FileHash -LiteralPath $Out -Algorithm SHA256).Hash -ne $made.bundle_sha256) { throw 'Bundle changed' }
if ($made.warnings.Count -or $made.scan_skipped.Count) { Write-Warning 'Review the official report privately before continuing' }
```

主会话在私有环境逐条核对正式报告，包括任何警告、扫描遗漏与预检差异。核准后才执行下段，使用刚才工具生成的同一个文件。

```powershell
Assert-AvailableMemory
$currentSha = git -C $Repo rev-parse HEAD
if ($LASTEXITCODE -or $currentSha -ne $Final) { throw 'Recheck the commit' }
node cli/makefun.mjs check --kit . --repo $Repo --transcripts $Out
if ($LASTEXITCODE) { throw 'Check failed' }
Assert-AvailableMemory
node cli/makefun.mjs grade-local --kit . --bot $Repo --commit $Final --driver process --bundle $Out --json
if ($LASTEXITCODE) { throw 'Local grade failed' }
```

主会话检查输出，不能只看命令是否结束。`check` 应对应同一最终 SHA 和包，所有本地项无失败，记录结构、用量、时间及原创来源过关。计分会话及其用量时间在各自开赛至实际收件之间，容差 60 秒不能用于拖延。只有发起作用的旧父聊天按 kit 的父链规则处理，不能把真正施工会话改称父聊天来绕过时间检查。至少 5 个实质助手回合，计入行可解释比例 ≥30%，每个入口至少一行原创，同一计入文件要有两条不同助手写入消息各自引入并留到末版的行。还要核全量开发样例、`valid`、最终提交、干净工作树、复现及两次输出一致。Windows `process` 本地成绩只作参考。平台独有的公开性、归属、重复、独立参赛资格、额度和接收状态仍需单列。

## 什么时候继续，什么时候停止

以下均为北京时间。晚间按 19:00 可开始估算，具体看 Martin 授权和实际到账时刻。**表中提前量是内部建议，平台只认截止前实际收件。** 每题在专项排查外再留 10–15 分钟核全会话、10–15 分钟核仓、10–15 分钟官方预检与正式检查、10–15 分钟给主会话处理在线复核和回执，串行预留每题 90 分钟。缺原件或需外部回复没有可靠耗时，先跳过，不耗尽下一题的时间。

|节点|放行或停止|
|---|---|
|12 月 27 日 17:30 前|只做本地完善。施工者冻结版本，列齐原生日志、写入、修订、用过的指令文件和最后一轮变更。主会话比对上表和后续交接，标出缺件。不因时间已到而发布、打包或付款。|
|18:00–19:00|主会话核真起点、来源类型、隐私、授权、实际到账和最新规则。若资金未到，继续本地检查。若共用来源不成立，整组暂停。仅某一题不合格就跳过该题。|
|19:00–20:30 / 20:30–22:00|先 WeightedTile，再 GameOfLife。每题先核来源和 Git，再跑官方预检、封装和检查。未过关不进入付费阶段。|
|22:00–23:30 / 23:30–次日 01:00|KenKen 只处理一版，换版则重新分配时间。TSP 仅在资料、授权和余量都齐时启动。Knight 只有 Martin 明确仍要参加且首次写入问题可证才插到队首，后面各顺延 90 分钟。|
|12 月 28 日 08:00|复核真实回执、当前生效版本及可重试次数。按各题目标收件时间倒排，倒排起点取授权、到账和共用查证都完成的最晚时刻。|
|08:30 / 09:30|按 90 分钟预算，Knight 最晚建议 08:30 从零开题，其余最后一个完整时段最晚 09:30 开始。若 08:00 才就绪，其余最多两个完整时段。迟到时优先保留已核齐的前排题。|
|10:00 / 11:00|Knight 目标 10:00 收件，其余目标 11:00。之后各自不再新付，只留两小时核对回执、处理已获准的纠错。已付未收件先查原凭据，绝不重复付款。已收件优先保住有效版本。|
|**12:00 / 13:00**|**Knight 于 12:00 停止，其余四题于 13:00 停止。** 对应 `entries_close` 分别为 04:00Z / 05:00Z。不要误用链上登记或决赛评测结束时间。若 28 日晚才到账，全部放弃。|

主会话逐题私下留存最终仓名与提交号、kit 指纹、原件索引版本、包摘要、预检和检查结论、未解决项、实际服务器回执与生效版本。换源码、正式仓、会话、工具包或参数后重核，不覆盖旧证。未收到有效回执不得记为成功。可用内存低于 1,536 MiB 停新重计算，低于 1,024 MiB 等待并重算时间。08:00 配额重置只影响并发安排，不能延长赛事截止。

## 本次核查能证明到哪一步

- 在 FIXPLAN 的 17 份定位上增加四份盲审、WeightedTile 二轮施工、[GameOfLife 二轮规划](https://github.com/fenghu-163/makefun-entries/blob/c188ef58bf36c96d5981d2bb97b0f252f852c9e5/PLAN2.md)、[KenKen 二轮规划](https://github.com/fenghu-163/makefun-entries/blob/ecb13146340e609579109458c1950e58d297f403/PLAN2.md)与 [TSP 二轮规划](https://github.com/fenghu-163/makefun-entries/blob/e8bd0e4d382dcbd88538d2d175454d0a4187b513/PLAN2.md)。至本次快照，依表序 6、5、5、5、4，共 **25 份原生日志**。各题 JSON 的 `asOf` 是本轮扫描开始时间，`snapshotHTTPDate` 是前次公开页面读取时间。晚间仍须刷新。
- 通过既有交接标识、Orca 返回的原生 ID 映射与派工标记逐项核对。KenKen 盲审导出以 `ctx_5deb84707260` 对上原件。各有一条 worker 派工标记，均属 `run_5706b591f0cc`。检查到的 Codex `parent_thread_id` 与 Orca `creatorDispatchId` 均为空。这只能说明未从这两个字段直接取得父记录，不能推断没有父会话。启动者仍须回到实际派工端核查。
- 各份原件有非空 `base_instructions` 文本、用户侧 AGENTS.md 标记和带 info 的 token_count 事件，首尾两行时间在相应赛事窗口内。GameOfLife 和 TSP 的旧报错值得回原件重新核验。以上是结构检查，不能证明全程真实、能对外披露、所有时间与用量合规、指令已收齐或工具已接受。哈希只标记本次读取时的字节。参与者清单仍须在锁版时更新。
- 核对六份候选 Git 树、五份旧检查及报错摘要、五套本地 kit 清单内合计 79 个文件。各 kit 的 `competition.yaml`、`RULES.txt`、`cli/makefun.mjs` 另对照 FIXPLAN 所存官方摘要。已执行上面的只读脚本，其他三段 PowerShell 只做语法和源码参数核对。首次可用内存 2,571 MiB。未构造或跑分，未执行官方预检、封装、付费或任何参赛操作，未访问钱包。
- [本次规划会话导出](evidence/provenance-orca.json)原样保存 `orca agent read orca_session_id:9910babd-a5f5-47f2-810b-fa426143310c --limit 100 --json` 的标准输出。`limited=true`，仅供交接，不含此后提交和完成回报。原生会话 `01a2b41d-c78c-7493-ae89-b4952c881b86` 留在本机。这里没有 Martin 原话、父聊天正文或参赛包。
