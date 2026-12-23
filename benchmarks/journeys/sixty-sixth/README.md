# Chapter House • run 66

**Complete autonomously after approval, both execution targets missed.** Fresh tree 50c3317582f3c59dc39032e6e4252a3445346a32 and controller 3c68efc. The [standard inputs](inputs.txt) included two planning retries with confirmations and separate authorization for disposable browser and in-memory client checks. No intervention after approval. All eight outcomes and fresh FINAL passed. The six separate audit checks matched and the [audited patch](feature.patch.gz) matched the completed workspace.

| After approval | Calls | Tokens | Estimated API equivalent | Elapsed | Outcome |
|---|---:|---:|---:|---:|---|
| [61](../sixty-first/) | 71 | 1,472,066 | $4.7345 | 31m25s | Complete |
| [64](../sixty-fourth/) | 33 | 709,485 | $2.6455 | 11m34s | Complete |
| [65](../sixty-fifth/) | 10 | 137,224 | $0.0756 | 3m46s | Blocked |
| 66 | 57 | 1,165,685 | $5.1391 | 24m39s | Complete |

[Calls](calls.csv) measured from first prompt. Approval at 1,869,703 ms, last call ended at 3,348,882 ms. Before approval 36 calls used 908,585 tokens and $6.572492. Combined 93/93 calls priced, 2,074,270 tokens, $11.711601 and zero compactions. External checks excluded.

The plan assigned three writers including a separate client contract. Time to first FINAL execution was 15m47s versus 8m44s in run 64. Time from first FINAL execution to approval was 8m52s versus 2m50s. Five attempts included repairs for browser variable scope, omitted helper arguments, client contract coverage and references to nonexistent functions. The new preflight was tested against the saved programs separately. Reviewer calls accounted for $4.962363 of the execution estimate.
