# Knight A provenance dry run | NO-GO

Keep runbook B. Skip Knight ($1.40). Deadline 2026-12-28 12:00 Shanghai. This branch contains evidence only. No registration, payment, signing, submission or candidate changes.

Local knight-prov/entry is a clean clone of 2cfb95d6cd6a8dddd9660b4050ac78ad23835ddc. Its main.py matches blind A at 999d50339e99e78b7eba66bef60054e7213a6f1d byte for byte. LICENSE and main.py total 8,159 bytes. Four unchanged native session copies remain private in knight-prov/sessions outside the report repository. See evidence/hashes.json for SHA-256 and source commits.

Official knight-astra-20261226/kit commands below use E for the local clone and T for knight-prov/transcripts.tar.gz. S represents four separate --session arguments in preRun, plan, build, blind order.

    node cli/makefun.mjs grade-local --kit . --bot E --driver process --json
    node cli/makefun.mjs bundle --repo E --prompt-origin other --prompt-via "Orca orchestration dispatched the Knight workers" --out T --dry-run S
    node cli/makefun.mjs check --kit . --repo E --transcripts T
    node cli/makefun.mjs check --kit . --repo E
    node cli/makefun.mjs check --kit . --repo E --transcripts PRE_RUN_JSONL --json

Public dev grade valid 100/100 (exit 0). Bundle exited 1 at prompt validation. No archive exists. The first check exited 1 on missing T. The second exited 1 with 6 passes, transcripts_present failed, 15 skipped including GitHub README and 5 deferred. Local clone has a filesystem remote. Paths in published evidence are abbreviated.

The last check (exit 1) reads only the original preRun JSONL. Official attribution is 0/171 (25 read, 146 absent), no authored entrypoint line, no qualifying revision across messages and no run record. At this denominator at least 52 lines, authored entrypoint content and two qualifying writes are needed. Four-session attribution remains untested.

Main chat must trace the original human message(s) initiating Knight work across the original run and later review chain, verify all contributing parent and worker logs, and privately provide the exact initiating words via --prompt-file with origin other and truthful routing. No dispatch text, later approval or reconstructed prompt can substitute. The prompt alone cannot establish code attribution. Recheck genuine original writes and revisions with the official complete bundle before considering payment. Keep raw logs and original words out of Git.
