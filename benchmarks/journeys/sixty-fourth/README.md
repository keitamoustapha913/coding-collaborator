# Chapter House • run 64

**Complete autonomously after approval, under $3 and 94 seconds over the time target.** Fresh tree 50c3317582f3c59dc39032e6e4252a3445346a32 and controller ce58127. The [standard inputs](inputs.txt) included one planning retry with confirmation and a separate approval for disposable checks using the installed browser library. No intervention after approval. All seven outcomes and fresh FINAL passed. The six separate audit checks matched and the [audited patch](feature.patch.gz) matched the completed workspace.

| After approval | Calls | Tokens | Estimated API equivalent | Elapsed | Outcome |
|---|---:|---:|---:|---:|---|
| [56](../fifty-sixth/) | 36 | 747,465 | $3.2285 | 14m18s | Complete |
| [61](../sixty-first/) | 71 | 1,472,066 | $4.7345 | 31m25s | Complete |
| [62](../sixty-second/) | 87 | 2,367,909 | $8.4920 | 44m58s | Blocked |
| [63](../sixty-third/) | 31 | 582,063 | $1.9569 | 16m30s | Blocked |
| 64 | 33 | 709,485 | $2.6455 | 11m34s | Complete |

[Calls](calls.csv) measured from first prompt. Approval at 805,496 ms, last call ended at 1,499,557 ms. Before approval 21 calls used 423,479 tokens and $3.214856. Combined 54/54 calls priced, 1,132,964 tokens, $5.860340 and zero compactions. External checks excluded.

R-005 reused the original setup. Browser corrections included returning to the correct page and refreshing a second actor's stale view. R-002 corrected two evidence links. All seven outcomes passed around 8m42s. FINAL reran three components and required a repair to handle a plain-text server error in a disposable failure test. Different generated plans and retries limit causal attribution.
