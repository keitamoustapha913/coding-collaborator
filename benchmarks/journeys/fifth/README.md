# Chapter House • fifth live benchmark

Deliberator [8e3cdbe](https://github.com/keitamoustapha913/coding-collaborator/commit/8e3cdbe) marked seven outcomes and FINAL complete. Execution took seven minutes with no operator input after approval. Planning needed two interventions, and the [independent replay](replay.txt) found two regressions.

| Measure | [First](../README.md) | [Second](../clean/README.md) | [Third](../linked/README.md) | [Fourth](../autonomous/README.md) | [Fifth](calls.csv) |
|---|---:|---:|---:|---:|---:|
| Reported tokens | 1,409,746 | 1,302,238 | 697,355 | 454,284 | 671,275 |
| Estimated API equivalent | $8.45 | $7.71 | $4.27 | $3.28 | $4.58 |
| Elapsed from first prompt | 35m 56s | 31m 48s | 21m 53s | 12m 35s | 17m 00s |
| Active model time, overlaps counted once | 28m 32s | 28m 05s | 17m 09s | 10m 00s | 13m 58s |
| Priced / attempted calls | 94/95 | 86/87 | 45/45 | 30/30 | 42/42 |
| Peak reported context | 26,623 | 25,230 | 23,257 | 24,520 | 23,541 |
| Reported compactions | 0 | 0 | 0 | 0 | 0 |
| Discussion through planning tokens | 345,355 | 248,290 | 174,162 | 160,903 | 315,347 |
| Execution tokens | 1,064,391 | 1,053,948 | 523,193 | 293,381 | 355,928 |
| Execution estimate | $5.52 | $5.56 | $2.83 | $1.87 | $1.98 |
| Execution reviewer calls | 19 | 25 | 12 | 11 | 11 |
| Post-edit Chrome runner invocations | 25 | 28 | 10 | 6 | 13 |
| Stops after approval | 6 plus an exception | 3 | 2 | 0 | 0 |
| Reviewed outcomes | 8 + final | 7 + final | 6 + final | 8 + final | 7 + final |
| Independent checks outside SQLite integer range | Failed | Passed | Failed | Passed | Failed |

Compared with run four, tokens rose 47.8%, cost rose 39.8% and elapsed time rose 35.1%. Peak context fell 4%. The first 20 calls cost $2.60062 and the last 22 cost $1.97970. The total estimate of $4.58033 uses logged model rates and excludes operator and independent replay costs. Elapsed time includes operator response time. Earlier sessions have some unpriced calls and the comparison excludes separate interrupted attempts.

## What happened

- A fresh fixture matched tree `50c3317582f3c59dc39032e6e4252a3445346a32`. The package locks and first nine [inputs](inputs.txt) matched run four. Installed dependencies were copied. Deliberator used a new history and a public loopback preview. No generated patch or prior regression memory was supplied.
- Planning accounted for 154,444 of the 216,991 extra tokens. The first plan review lacked the original database schema and browser assertions. The operator requested a retry. The next review still lacked the schema. The operator then explicitly requested both source files. The reviewer confirmed compatibility. The original signed-integer boundary concern was absent from the approved backend examples.
- The operator approved workspace writes and local server access, which also allows outbound connections. The final confirmation was the last input. The original Atlas journey passed. A separate UI baseline had no registered pre-edit command. The disposable backend baseline could not obtain a writable temporary directory. Only one of three baseline entries was observed.
- Post-edit backend verification passed on its first attempt. UI review requested additional evidence for empty history and approved requests. A supplemental script timed out and the manager recovered without operator input. The paired reviewer requested independent repeats for two shared Atlas observations. Eight direct runner executions and five inside supplemental scripts were recorded, excluding other custom browser interactions. FINAL executed all three journeys afresh.
- The workflow produced the [three-file patch](feature.patch) with no schema, dependency or test changes. These are individual samples with different task groupings. They cannot isolate the effect of a specific controller change.

## Independent verification

Apply the patch on another fresh copy using the [fixture instructions](../README.md) with `$d/fifth/feature.patch`. Run the three Chrome commands, then extra.py and `python3 -B "$d/linked/parity.py"` separately because both extra checks exit unsuccessfully.

All three standard journeys passed. During the interrupted-request check, Cancel remained enabled while a retry was pending. Closing the browser with the request held obscured the assertion. A diagnostic copy captured the same button state before releasing the request and asserted it afterwards. A separate diagnostic continuation logged the mismatch and confirmed the remaining stale-action, history and rebooking checks. The unchanged extra suite still counts as failed.

The backend passed ordinary owner, foreign, approved, missing and repeated cancellation cases. Both identifiers outside SQLite's signed 64-bit range raised OverflowError instead of returning HTTP 409. Rows remained unchanged. The generated application was left unchanged throughout replay.
