# Chapter House • run 56

**7/7 plus fresh FINAL, all six external checks matched. Autonomous after approval, both execution targets missed.** Fresh tree 50c3317582f3c59dc39032e6e4252a3445346a32 and controller 111975e. [Inputs](inputs.txt) follow run 40 plus two planning retries and confirmations after startup and final coverage review. No post-approval intervention.

| After approval | Calls | Tokens | Estimated API equivalent | Elapsed | Outcome |
|---|---:|---:|---:|---:|---|
| [53](../fifty-third/) | 43 | 859,120 | $3.1770 | 18m26s | Complete |
| [54](../fifty-fourth/) | 41 | 829,515 | $2.2594 | 11m57s | Blocked |
| [55](../fifty-fifth/) | 6 | 89,312 | $0.0131 | 2m49s | Blocked |
| 56 | 36 | 747,465 | $3.2285 | 14m18s | Complete |

[Calls](calls.csv) measured from first prompt. Approval at 1,050,292 ms, last review ended at 1,907,925 ms. Before approval 32 calls used 705,607 tokens and $4.586286. Combined 68/68 calls priced, 1,453,072 tokens, $7.814801 and zero compactions.

Review cost $3.176671. FINAL first needed separate storage for the two response orders. Independent review then caught missing unaffected reservation and empty queue comparisons. Two repairs and fresh reruns followed. The [audited patch](feature.patch.gz) matched the completed workspace. The separate audit is excluded from agent timing and costs. Commit f832087 was tested separately on a copy of the plan and did not change this run.
