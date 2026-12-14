# Chapter House • fourth live benchmark

Deliberator [fc1b67c](https://github.com/keitamoustapha913/coding-collaborator/commit/fc1b67c) completed eight outcomes and FINAL without operator input after approval. The automated portion took **5m 45s**. The first prompt through completion took **12m 35s**, including the conversation, operator response time, documents, plan review and approvals.

## Completed sessions

| Measure | [First](../README.md) | [Second](../clean/README.md) | [Third](../linked/README.md) | [Fourth](calls.csv) |
|---|---:|---:|---:|---:|
| Reported tokens | 1,409,746 | 1,302,238 | 697,355 | 454,284 |
| Estimated API equivalent | $8.45 | $7.71 | $4.27 | $3.28 |
| Elapsed from first prompt | 35m 56s | 31m 48s | 21m 53s | 12m 35s |
| Active model time, overlaps counted once | 28m 32s | 28m 05s | 17m 09s | 10m 00s |
| Priced / attempted calls | 94/95 | 86/87 | 45/45 | 30/30 |
| Peak reported context | 26,623 | 25,230 | 23,257 | 24,520 |
| Reported compactions | 0 | 0 | 0 | 0 |
| Discussion through planning tokens | 345,355 | 248,290 | 174,162 | 160,903 |
| Execution tokens | 1,064,391 | 1,053,948 | 523,193 | 293,381 |
| Execution estimate | $5.52 | $5.56 | $2.83 | $1.87 |
| Execution reviewer calls | 19 | 25 | 12 | 11 |
| Post-edit Chrome command executions | 25 | 28 | 10 | 6 |
| Blocked stops after approval | 6 plus an exception | 3 | 2 | 0 |
| Reviewed outcomes | 8 + final | 7 + final | 6 + final | 8 + final |
| Independent checks outside SQLite integer range | Failed | Passed | Failed | Passed |

Compared with run three, reported tokens fell 34.9%, estimated cost fell 23.3% and elapsed time fell 42.5%. Execution accounted for 229,812 of the 243,071 tokens saved. Review still consumed 187,547 execution tokens and $1.59. Peak context rose 1,263 tokens. The fourth session used 20 Astra calls and 10 Luna calls. The estimate uses the recorded rates for the Deliberator agents only. It excludes the operator, independent replay and infrastructure. The exact estimate was $3.27626. Earlier sessions have some unpriced calls and the comparison excludes separate interrupted attempts.

## Setup and intervention log

A new fixture matched Git tree `50c3317582f3c59dc39032e6e4252a3445346a32`. The run reused installed dependencies with matching locks. It used a fresh Deliberator history, an unmodified application and a public loopback preview. No previous patch or stored edge case was supplied. The first nine [inputs](inputs.txt) match run three. As before, discovery explicitly identified the parent package directory and the runner's temporary setup. The operator approved workspace writes and local server access, which also allows outbound connections. There was no manual planning revision. The final confirmation was the last input.

The plan reviewer added database boundary coverage and required the normal Atlas journey on the edited app. The controller located FastAPI in the declared directory. Three of four pre-edit entries recorded observations from one original Chrome journey. The separate backend baseline remained unverified because the pre-edit policy excluded its write-enabled check.

Two backend verifier attempts failed during test setup. The manager redirected verification and the third attempt passed independent review. No operator edited files, supplied results or granted extra access. The file audit used no elevated permissions. Three post-edit Chrome commands supplied observations reused 12 times across matching tasks. FINAL ran all three again. The backend reviewer recorded two cases for future work in the same project. This clean run did not test retrieval from previous sessions.

## Independent quality check

The [generated patch](feature.patch) touched only the three allowed files. On another fresh copy, all three Chrome journeys, extra checks and both integer boundaries passed. The [replay log](replay.txt) covers approval, cancellation, reload, removal from the queue, rebooking, interrupted requests, stale decisions, separate histories and conflict handling. Both out-of-range identifiers produced HTTP 409 with unchanged rows. Compare the [previous replays](../linked/replay.txt).

To reproduce, follow the [fixture instructions](../README.md) using `$d/autonomous/feature.patch` in place of the first patch. After extra.py, run `python3 -B "$d/linked/parity.py"` from the prepared directory. Replay time is excluded from all live timings.

This is one successful autonomous execution after approval. The number of tasks and model decisions varied across runs. Repeated clean trials would be needed to estimate how often it completes unassisted.
