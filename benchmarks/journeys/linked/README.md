# Chapter House • third live benchmark

On 14 December 2026 Deliberator [8229054](https://github.com/keitamoustapha913/coding-collaborator/commit/8229054) completed the six planned outcomes and FINAL in a single session. It needed **two interventions after approval**. The generated app passed the ordinary and cancellation journeys. It regressed on a database boundary case that the previous app handled.

## Completed sessions

| Measure | [First](../README.md) | [Second](../clean/README.md) | [Third](calls.csv) |
|---|---:|---:|---:|
| Reported tokens | 1,409,746 | 1,302,238 | 697,355 |
| Estimated API equivalent | $8.45 | $7.71 | $4.27 |
| Elapsed from first prompt | 35m 56s | 31m 48s | 21m 53s |
| Active model time, overlaps counted once | 28m 32s | 28m 05s | 17m 09s |
| Priced / attempted calls | 94/95 | 86/87 | 45/45 |
| Peak reported context | 26,623 | 25,230 | 23,257 |
| Reported compactions | 0 | 0 | 0 |
| Discussion through planning tokens | 345,355 | 248,290 | 174,162 |
| Execution tokens | 1,064,391 | 1,053,948 | 523,193 |
| Execution estimate | $5.52 | $5.56 | $2.83 |
| Execution reviewer calls | 19 | 25 | 12 |
| Post-edit Chrome command executions | 25 | 28 | 10 |
| Blocked stops after approval | 6 plus an exception | 3 | 2 |
| Reviewed outcomes | 8 + final | 7 + final | 6 + final |

Compared with the second completion, reported tokens fell 46.5%, estimated cost fell 44.6% and elapsed time fell 31.2%. Execution alone used 50.4% fewer tokens. FINAL took one reviewer call. Three shared observations are excluded from the 13 direct browser records. The remaining ten executions include one failed attempt and three fresh final journeys. Previous totals include browser commands nested inside Python checks. Counts exclude pre-edit baselines and operator replays.

The third run included 11,904 cached input tokens. Luna used 257,701 tokens in 20 calls ($0.0333) and Astra used 439,654 in 25 ($4.2382). Estimates use Deliberator's configured rates, excluding operator and separate replay work. Each earlier completion lost usage for a timed-out model review, so those token and cost figures are lower bounds. The third run's verification command timeouts are included in wall time. All model calls returned usage.

| Including unsuccessful sessions, excluding gaps | First | Second | Third |
|---|---:|---:|---:|
| Attempts | 2 | 2 | 1 |
| Reported tokens | 1,565,697 | 1,670,857 | 697,355 |
| Estimated API equivalent | $9.79 | $10.15 | $4.27 |
| Elapsed | 42m 05s | 49m 02s | 21m 53s |

## Protocol and autonomy

The [original fixture](../fixture.json) was prepared in a fresh directory with Git tree `50c3317582f3c59dc39032e6e4252a3445346a32`, matching dependency locks, reused installed packages and a new Deliberator history. No prior patch was supplied. The operator ran ordinary Atlas before edits, used the public preview for discovery and interacted through the CLI. The [first nine inputs](inputs.txt) match the second completion exactly. Models generated the specification, blueprint, plan, product changes and verification scripts. Deliberator and the test runner stayed unchanged.

- During planning the operator corrected three settings that the runner supplies or defaults. Workspace writes and local server access were approved for planned checks. Local server permission also enables outbound connections.
- After approval, the operator clarified the Python import directory after a timeout and a missing FastAPI import. Later the file audit requested a separate grant for workspace writes and local server access. No manual result was entered.
- The manager retried further backend harness failures. The controller applied a reviewed one-fragment correction to the Cancel button's accessible name, then repeated the affected checks. The scope verifier corrected its own assumption about literal button markup.
- The original Atlas flow and file inventory were recorded. Four other pre-edit entries were unverified. The same product request was grouped differently, combining the button and persistent history in this run. Different plans, operator timing and one sample per version limit causal conclusions.

## Independent comparison

The [replay log](replay.txt) covers all three saved patches on fresh copies. Each passed all three Chrome journeys, empty history, interrupted request and retry, both stale decisions, separate histories and rebooking. Each passed owner cancellation and returned 409 without changing stored rows for foreign, approved, missing and repeated requests. The third patch changed only the three permitted files.

The [common backend check](parity.py) calls the registered handler directly. For identifiers one below and one above SQLite's signed 64-bit range, the first and third patches raised OverflowError. The second returned 409. No rows changed. This extra comparison was outside Deliberator's final checks. The [measured patch](feature.patch) remains unchanged.

To reproduce, use the [parent replay instructions](../README.md) separately for each patch. Select `$d/feature.patch`, `$d/clean/feature.patch` or `$d/linked/feature.patch`. After running extra.py in the prepared directory, run `python3 -B "$d/linked/parity.py"`. It exits nonzero on the first and third versions to expose the regression.
