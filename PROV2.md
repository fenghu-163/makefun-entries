# PROV2 | 2026-12-27 CST

Both NO-GO. Only local process examples ran. No signup, payment, submission or package. Initial RAM 2412 MiB. From makefun-bounties root, python kt-prov/run2.py and python kt-prov/context.py use inventory db55bd21. Single-core mask 8, sequential jobs, 1536 MiB launch gate. See evidence2 for raw kit streams and exit codes with launch RAM.

|Title and pinned commit|grade-local|check|bundle --dry-run|
|---|---|---|---|
|KenKen B/BN 5dbb7e493063e9f7e5fa08bb61a157bfbe792e64|0 valid 3/3 100|1 transcripts_present|1 prompt-file required|
|TSP V2 45df0aaee784ab8542f81ceca970091e01ba1212|0 valid 2/2 100|1 transcripts_present|1 prompt-file required|

All kit file hashes, native log hashes and clean Git trees including LICENSE matched. For each title five originals have 18557 base instruction characters, AGENTS.md user context at line 8, dispatch at 12 and usage events. See *-context.json and tool references in each title JSON. Orca run-show --id run_5706b591f0cc --json --full points to coordinator term_dd8452ce-6030-4912-a7d5-19485f3f30a8 (Muse bridge coordinator). This identifies a routing endpoint only. No direct parent thread ID. Main chat must match each dispatch to the actual initiating chat and verify route and original words. The observed worker route used for diagnostics cannot establish human initiation. Collection never started. Transcript checks and hidden cases remain unknown.

* KenKen only: select kenkencage below. Verify independent plan 117962b0, preRun 165/172/191 and BN build 138/145. Rebuilt domains.txt byte identical, 712833 bytes printable ASCII/LF. Confirm entry_source in official review. Discard A results for this decision.
* TSP only: select tsp below. Verify preRun 88/95, 294/366/401, 301, 331 and 513 against main.py and verify.py. Check official preview for actual system context, instruction files and parent of worker opening. Native markers alone cannot clear earlier omissions. Stop if unresolved.

## Main chat only, submission stage

Run separately per title from project root. Supply verified absolute paths in $Words (original message file), $Sessions (all relevant original files, reconcile with context inventory), $Parents (missing ancestors nearest first, max four), $Out (fresh private archive path outside repo), and confirmed route in $Via. Never chain siblings. Stop if an authentic branch cannot be represented. Recheck eligibility, time window, privacy, completeness and RAM before each operation. No fabricated context or manual archive edits.

~~~powershell
$Title = 'kenkencage' # second independent run uses 'tsp'
$Root = (Get-Location).Path
$Repo = Join-Path $Root "kt-local/$Title"
$Kit = Join-Path $Root "$Title-astra-20261226/kit"
$Final = (Get-Content -Raw "kt-prov/evidence2/$Title.json" | ConvertFrom-Json).candidate.commit
if ((git -C $Repo rev-parse HEAD) -ne $Final -or (git -C $Repo status --porcelain)) {throw 'Review tree'}
if (!$Words -or !$Via -or !$Sessions -or @($Parents).Count -gt 4 -or !$Out -or (Test-Path $Out)) {throw 'Review inputs'}
$Options = @('--repo',$Repo,'--no-discover','--prompt-origin','other','--prompt-file',$Words,'--prompt-via',$Via)
foreach ($f in $Sessions) {$Options += @('--session',$f)}
foreach ($f in $Parents) {$Options += @('--parent-session',$f)}
Set-Location $Kit
node cli/makefun.mjs bundle @Options --dry-run --json
if ($LASTEXITCODE) {throw 'Stop'}
~~~

Only after main chat reviews the entire preview and confirms all required records and privacy, continue in that same shell. Inspect every result before proceeding. Any failure or missing evidence keeps NO-GO.

~~~powershell
node cli/makefun.mjs bundle @Options --out $Out --json
if ($LASTEXITCODE) {throw 'Bundle failed'}
node cli/makefun.mjs check --kit . --repo $Repo --transcripts $Out
if ($LASTEXITCODE) {throw 'Check failed'}
node cli/makefun.mjs grade-local --kit . --bot $Repo --commit $Final --driver process --bundle $Out --json
Set-Location $Root
~~~

orca.json is an unchanged limited Orca read snapshot of this review worker before commit. Native competition sessions stay local.
