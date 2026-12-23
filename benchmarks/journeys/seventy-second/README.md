# Chapter House • run 72

**Autonomous after approval. Both execution targets missed.** Fresh tree 50c3317582f3c59dc39032e6e4252a3445346a32 and controller 8bdf84b. [Inputs](inputs.txt) include one planning retry and approval of the disposable harness. All seven outcomes and fresh FINAL passed. The six external checks matched, and the audited patch matched the final workspace.

| After approval | Calls | Tokens | Estimated API equivalent | Elapsed | Outcome |
|---|---:|---:|---:|---:|---|
| [64](../sixty-fourth/) | 33 | 709,485 | $2.6455 | 11m34s | Complete |
| [71](../seventy-first/) | 73 | 1,765,531 | $5.9115 | 47m43s | Blocked |
| 72 | 43 | 1,017,278 | $4.2027 | 19m00s | Complete |

[Calls](calls.csv) measured from first prompt. Approval at 1,132,165 ms, last call ended at 2,272,334 ms. Before approval 27 calls used 619,070 tokens and $4.751074. Combined 70 priced calls used 1,636,348 tokens and $8.953754. No reported compactions. External checks excluded.

Review accounted for $4.078167. FINAL included five review calls and a correction to run all scenarios in the approved order. The controller change for explicit journey order shipped after launch and is outside this measurement.
