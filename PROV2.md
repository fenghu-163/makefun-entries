# Game of Life B | NO-GO | 2026-12-27 CST

First available RAM 2647 MiB. Single CPU. Local entryLF clean at 418984a9338689f64f93752d1ae0a12ef27a5adf. A default clone converted LF to CRLF, so used a fresh clone with core.autocrlf=false. Verified three blobs and file hashes, three kit hashes, five original session hashes and legacy archive hash against five-provenance evidence. Added project bin to PATH for Python 3.13.16.

* grade-local exit 0, 2/2, 100. No server prediction.
* bundle dry-run exit 1. Supplied verified preRun dispatch as via, origin other and real AGENTS.md path. First remaining gate is Martin's verbatim opening message. No manifest or archive. No claim of downstream validation. All five logs have base instructions recorded per audit. Let CLI verify in-session coverage.
* Legacy diagnostic check exit 1, 15 pass, 6 skip, 5 submission-only, one failure transcripts_run_record. Never use that filtered archive. Fresh check pending.
* exits2 arrays are MiB, exit, stdout bytes, stderr bytes. Raw results and run.py remain beside repo. worker2.json is an unchanged in-progress Orca history snapshot only. Original sessions stay local.

## Main chat only, from workspace root in PowerShell

Trace all dispatch IDs in results2 to parents. Confirm other and via truthfully describe the start or stop for reconciliation. Save the entire actual human opening in opening.txt locally. Put absolute paths of all additional complete parent and contributing native sessions in parents.txt, one per line. Verify actual instruction files, MCP usage, provider and effort across all contributors. Add missing --context and documented MCP/provider/effort flags to $b as supported by records. Never invent a system prompt or declare none to bypass a warning.

~~~powershell
$ErrorActionPreference='Stop'
$w=(Resolve-Path gameoflife-prov2-20261227).Path
$entry="$w/entryLF"
$kit=(Resolve-Path gameoflife-astra-20261226/kit).Path
$env:Path="$kit/../bin;$env:Path"
if ((git -C $entry rev-parse HEAD) -ne '418984a9338689f64f93752d1ae0a12ef27a5adf' -or (git -C $entry status --porcelain)) {throw 'entry changed'}
$b=@('bundle','--repo',$entry,'--no-discover','--prompt-origin','other','--prompt-via','Orca worker dispatch ctx_b5c57c27c2f5','--prompt-file',"$w/opening.txt",'--context',"$env:CODEX_HOME/AGENTS.md")
foreach($s in (Get-Content -Raw "$w/repo/evidence/results2.json" | ConvertFrom-Json).sessions){
  $f="$env:CODEX_HOME/sessions/2026/12/$($s.nativeFile.Substring(16,2))/$($s.nativeFile)"
  if ((Get-FileHash $f).Hash -ne $s.sha256){throw 'session changed'}
  $b+=@('--session',$f)
}
$parents=Get-Content "$w/parents.txt"
if (!$parents){throw 'missing parents'}
foreach($p in $parents){$b+=@('--session',(Resolve-Path -LiteralPath $p).Path)}
Set-Location $kit
node cli/makefun.mjs grade-local --kit . --bot $entry --driver process --json
if ($LASTEXITCODE){throw 'grade'}
node cli/makefun.mjs @b --dry-run --json
if ($LASTEXITCODE){throw 'dry run'}
~~~

Stop and review session coverage, warnings, privacy, missing fields and run record. Only after review, in the same shell with completed inputs and sufficient RAM, run the official local archive and check.

~~~powershell
$out="$w/fresh.tar.gz"
if (Test-Path $out){throw 'choose unused output'}
node cli/makefun.mjs @b --out $out --json
if ($LASTEXITCODE){throw 'bundle'}
node cli/makefun.mjs check --kit . --repo $entry --transcripts $out --json
if ($LASTEXITCODE){throw 'check'}
~~~

Verify manifest.run and all checks before any separate release decision. No registration, payment, signing or submission performed.
