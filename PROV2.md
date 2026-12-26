# WeightedTile B — NO-GO

One current blocker is the official transcript bundle with a genuine run record. The first missing input is Martin’s complete original opening message. No source repair indicated. Keep the clean entry at f3f79176e1054db55bf61be0a636e854e2595341. Never use the report tree as the entry. Prior grade 100/100 was not repeated.

Official dev kit, origin other, eight explicit session files, no prompt file, no parent flags. Bundle dry run exited 1 with “makefun bundle: --prompt-origin other takes the person's words with --prompt-file <file>: bundle fills the prompt only from a message they typed”. Bare check exited 1 with “7 passed, 1 failed, 14 skipped, 5 checked at submission”. Only transcripts_present failed. Check with the absent archive exited 1 before content validation. See evidence2 for exact lines, with workspace prefix replaced. RAM MiB 2818 initially, 2281 at bundle, 2230 after checks.

Six prior hashes matched. Refreshed the prior active README session from native storage and included this active audit snapshot. All eight unedited copies remain locally in weightedtile-prov2/sessions. The final active log will grow. Refresh from native paths below. Do not publish private logs on the report branch.

## Main chat at authorized submission stage

1. Verify original dispatch chain and origin other. Save only the entire initiating human message verbatim to a private UTF-8 file. Never substitute a worker instruction. Verify via against the actual launch. Identify every parent nearest first through the human chat, up to four distinct links. Verify family completeness, including later work. Stop if evidence is unavailable.
2. PowerShell from makefun-bounties root, after workers finish, with at least 1536 MiB free and no competing packaging. Enter absolute paths without quotes. Add any additional verified sessions to $a before running bundle. Use official redaction flags for private material. Verify actual harness, model, provider, effort, system context and MCP details against native records. Resolve any CLI requests from authentic sources only.

~~~powershell
$root = (Get-Location).Path
$repo = Join-Path $root 'weightedtile-prov/entry'
if ((git -C $repo rev-parse HEAD) -ne 'f3f79176e1054db55bf61be0a636e854e2595341' -or (git -C $repo status --porcelain)) { throw 'Check entry' }
$out = Join-Path $root 'weightedtile-prov2/transcripts.tar.gz'
if (Test-Path $out) { throw 'Choose a fresh output path' }
$file = Read-Host 'Private verbatim opening message file'
if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw 'Missing prompt' }
$a = @('bundle','--repo',$repo,'--prompt-origin','other','--prompt-via','Orca orchestration dispatched the WeightedTile workers','--prompt-file',$file,'--out',$out)
foreach ($line in Get-Content weightedtile-prov2/report/evidence2/sessions.sha256) {
  $n = ($line -split '\s+')[-1]
  $p = Join-Path $env:CODEX_HOME ("sessions/2026/12/"+$n.Substring(16,2)+"/"+$n)
  if (!(Test-Path -LiteralPath $p)) { throw $n }
  $a += @('--session',$p)
}
$count = [int](Read-Host 'Verified parent count 1 to 4')
if ($count -lt 1 -or $count -gt 4) { throw 'Check chain' }
foreach ($i in 1..$count) {
  $p = Read-Host "Parent $i absolute path, nearest first"
  if (!(Test-Path -LiteralPath $p -PathType Leaf)) { throw 'Missing parent' }
  $a += @('--parent-session',$p)
}
Set-Location weightedtile-astra-20261226/kit
node cli/makefun.mjs @a --dry-run
if ($LASTEXITCODE) { throw 'Resolve run record before continuing' }
~~~

3. Review warnings, family, privacy and official redactions. Dry run writes no archive. Only after authorization and a clean review, in the same shell run

~~~powershell
node cli/makefun.mjs @a
if ($LASTEXITCODE) { throw 'Bundle failed' }
node cli/makefun.mjs check --kit . --repo $repo --transcripts $out
if ($LASTEXITCODE) { throw 'Hold entry' }
~~~

Confirm reproduction >=30%, main.py attribution, five assistant turns, two effective writes and every transcript gate. These remain unverified. Check repository ownership, homepage and deferred site checks separately. Deadline 2026-12-28 13:00 CST. No registration, payment or submission performed.
