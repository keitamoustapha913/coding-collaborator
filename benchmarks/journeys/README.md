# Chapter House lending benchmark

This is a small existing application built for this experiment. Its 19 files connect React and TypeScript, FastAPI, SQLite, password sign-in and signed sessions. Two members and a librarian use separate Chrome contexts. The starting point already supports requests and approvals. The new feature lets members cancel their own pending requests.

The exercise checks a chain of consequences. Ada cancels a request, sees the cancellation after reloading and loses the Cancel button. The librarian refreshes the queue and the book is available again. Ben requests it and the librarian approves Ben's request. Normal approval and sign-out must still work.

## Replay the application checks

Use a disposable local environment with Git, Node 24, npm, Python 3.10 with pip and Chrome. Set CHROME to the Chrome executable if it differs from /usr/bin/google-chrome. Start at the Deliberator repository root.

```bash
set -e
d="$PWD/benchmarks/journeys"
work=$(python3 -B "$d/prepare.py")
cd "$work"
npm ci
python3 -m pip install --target packages -r requirements.txt
git -C web rev-parse 'HEAD^{tree}'
(cd web && python3 -B tests/run.py Atlas)
git -C web apply "$d/feature.patch"
(cd web && python3 -B tests/run.py Atlas &&
  python3 -B tests/run.py Atlas Cancel &&
  python3 -B tests/run.py Birch Cancel)
python3 -B extra.py
git -C web diff --check
git -C web status --short
```

The expected original Git tree is `50c3317582f3c59dc39032e6e4252a3445346a32`. Check for changes only to api/requests.py, ui/api.ts and ui/pages/Mine.tsx. Each run builds the TypeScript frontend and starts a disposable loopback server with a fresh database and temporary account values. The extra checks cover empty history, delayed and interrupted cancellation, retry, stale actions in both directions and separate member histories.

To run new agents instead, stop before applying the patch. Start preview.py with Python from the generated directory for public discovery. Launch Deliberator from web with a fresh DELIBERATOR_HOME and DELIBERATOR_PREVIEW_URL=http://127.0.0.1:39321/. Use the generated prompt.txt, review the documents and the requested permissions, and run independent checks afterwards. A live run requires Codex access and incurs usage. Replaying the saved patch does not call any models.

## Live result on 14 December 2026

| Measure | [Catalogue](../four-repos/full-stack/README.md) | Chapter House completed session |
|---|---:|---:|
| Reviewed outcomes | 6 + final | 8 + final |
| Reported tokens including cache | 278,103 | ≥1,409,746 |
| Estimated API equivalent | $1.64 | ≥$8.45 |
| First prompt to completion | 7m 43s | 35m 56s |
| Active model time, overlaps counted once | 6m 06s | 28m 32s |
| Model calls | 28 | 95 |
| Highest reported context | 16,787 | 26,623 |
| Reported compactions | 0 | 0 |
| Blocked stops after approval | 0 | 6 plus one exception |

The operator played the user through discussion, document review, planning and permission decisions. Discovery used repository clues with a public preview available. Signed-in journeys ran during verification. The operator approved workspace writes and local server access, which also allows outbound connections. The benchmark app ran on loopback.

[Call log](calls.csv) includes one 122-second plan review timeout with no usage returned. Estimates use Deliberator's configured model rates and exclude the operator and development work. Initial discussion through planning used 345,355 reported tokens ($2.92). Execution used 1,064,391 ($5.52). Figures are rounded separately. An [earlier attempt](interrupted.csv) on b25a3f1 stopped in planning after 6m 09s because a second browser setup was required. Counting both sessions gives at least 1,565,697 tokens and about $9.79 over 42m 05s of session time, excluding the gap.

This was an assisted debugging run. Deliberator changed between attempts and during recovery. A mistaken import lookup paused the session. Repeated local runner configuration, incomplete repair instructions, and missing observations required intervention. The operator supplied empty-history and original approval evidence from actual runs. Two automatic baseline records remained unverified. The fix for capturing approved local suites before edits has regression coverage and still needs a fresh live trial.

The UI task alone used 448,368 tokens over 29 calls. The evidence log records 22 browser command executions across three variants including retries. The scope verifier also had to recover from incorrect newline handling and a JavaScript module mismatch. A useful next experiment is to reuse successful results for identical commands on the same revision and environment where isolation permits, while keeping independent review and a fresh final journey.

The completed patch passed a separate fresh installation and replay. These are different applications and single samples. The result shows working cross-role behaviour at small scale. It cannot establish performance in a large production repository.

## Isolated command replay

A follow-up check used the patched Chapter House app, installed dependencies from the benchmark, the Codex workspace command runner and real Chrome. The following overlapping assignments were chosen to measure sharing. Each group used the same approved local permissions and expected exact stdout.

| Group | Requested checks | Fresh commands | Shared results |
|---|---|---:|---:|
| A | Atlas, Atlas Cancel | 2 | 0 |
| B | Atlas Cancel, Birch Cancel | 1 | 1 |
| C | Atlas, Atlas Cancel, Birch Cancel | 0 | 3 |
| FINAL | Atlas, Atlas Cancel, Birch Cancel | 3 | 0 |

All checks passed with six executions for ten requests. This controlled replay measures command reuse only. It does not measure overall AI cost, speed or autonomy. The earlier live run used different task assignments.

See the [live follow-up and attempt-inclusive comparison](clean/README.md).

See the [third live run, independent quality checks and three-run comparison](linked/README.md).

## Carrying the fifth run's failures into a fresh application

For a new Deliberator exercise, run `python3 -B "$d/prepare.py" --with-regressions`. This copies [four regression examples](regressions.json) into the generated application's `.deliberator/regressions.json` after the original Git commit. They cover cancellation while a retry is pending and both identifiers outside SQLite's integer range. After run 39 the list also includes visible feedback after a stale cancellation and immediate recovery after a conflict with a still-pending request. Report these additional expectations separately when comparing with earlier runs. Keep this untracked input in place and exclude it from the count of product edits. Record this option in new comparisons because the agent receives additional acceptance criteria.

Omit the flag for an exact historical fixture or to replay saved patches. The earlier benchmarks and their patches remain unchanged.

See the [sixth live benchmark](sixth/README.md) for the first full run with these additional checks.

See the [seventh live benchmark](seventh/README.md) for the comparison after planning and verification changes.

See the [eighth live benchmark](eighth/README.md) for the full cost of final verification and the operator intervention.

See the [ninth live benchmark](ninth/README.md) for the autonomous result and independent comparison after verification changes.

See the [tenth live benchmark](tenth/README.md) for the first measured focused corrections, a verification setup stop and the independent replay.

See the [eleventh live benchmark](eleventh/README.md) for the execution ordering failure, recovery and independent replay.

See the [twelfth live benchmark](twelfth/README.md) for the autonomous run with verification dependencies and automatic recovery.

See the [thirteenth live benchmark](thirteenth/README.md) for shared original observations, final review corrections and measured savings.

See the [fourteenth live benchmark](fourteenth/README.md) for first-pass final verification, backend timeout recovery and the independent comparison.

See the [fifteenth live benchmark](fifteenth/README.md) for backend recovery, shared browser observations and the cost of planning and verification retries.

See the [sixteenth live benchmark](sixteenth/README.md) for lower planning usage, a verification stop, operator recovery and the independent comparison.

See the [seventeenth live benchmark](seventeenth/README.md) for Luna-to-Astra repair attempts, a planning retry, autonomous execution and five independent before-and-after checks.

See the [eighteenth live benchmark](eighteenth/README.md) for a clean run without recovery prompts, the Luna repair results and the independent before-and-after checks.

See the [nineteenth live benchmark](nineteenth/README.md) for lower review cost, planning and verification retries, and independent replay against run 18.

See the [twentieth live benchmark](twentieth/README.md) for feature grouping, autonomous recovery, measured costs and an independent replay against runs 18 and 19.

See the [twenty-first live benchmark](twenty-first/README.md) for early project checks, shared verification, the cost of missing original observations and independent before-and-after browser checks.

See the [twenty-second live benchmark](twenty-second/README.md) for complete original observations, fresh backend replay, automatic corrections and a two-book usability difference.

See the [twenty-third live benchmark](twenty-third/README.md) for a faster final verification, an incomplete baseline that required operator guidance and the full cost of recovery.

See the [twenty-fourth live benchmark](twenty-fourth/README.md) for restored post-approval autonomy, three planning interventions and the measured cost of repeated planning.

See the [twenty-fifth live benchmark](twenty-fifth/README.md) for lower post-approval execution costs, two unpriced interruptions and the independent cancellation replay.

See the [twenty-sixth live benchmark](twenty-sixth/README.md) for faster planning, higher verification usage, one planning retry and the independent authorization checks.

See the [twenty-seventh live benchmark](twenty-seventh/README.md) for automatic planning recovery, lower token use and the cost of four final verification attempts.

See the [twenty-eighth live benchmark](twenty-eighth/README.md) for lower final verification cost, automatic recovery and a two-book interaction difference.

See the [twenty-ninth live benchmark](twenty-ninth/README.md) for restored second-button independence, higher verification costs and a manual planning retry.

See the [thirtieth live benchmark](thirtieth/README.md) for lower execution costs, shared baseline readings and the remaining planning retry.

See the [fortieth live benchmark](fortieth/README.md) for the expanded conflict checks, autonomous completion and comparisons with runs 32 and 36–39.
