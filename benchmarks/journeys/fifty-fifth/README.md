# Chapter House • run 55

**Blocked at 0/7 during original observations.** Fresh tree 50c3317582f3c59dc39032e6e4252a3445346a32, controller c2f1f82. [Inputs](inputs.txt) follow run 40 plus one planning retry and an explicit planning clarification authorizing supplemental disposable Chrome observations with existing tools and permissions. Both were confirmed. No intervention after execution approval.

| Phase | Calls | Tokens | Estimated API equivalent | Elapsed |
|---|---:|---:|---:|---:|
| Through planning | 46 | 1,063,099 | $5.464467 | 24m39s |
| Execution to stop | 6 | 89,312 | $0.013092 | 2m49s |

[Calls](calls.csv) measured from first prompt. Approval at 1,479,101 ms, last call ended at 1,648,437 ms. All 52 calls priced, 1,152,411 tokens, $5.477559 and zero compactions.

The required backend observation ended in asyncio.exceptions.TimeoutError from wait_for. The process exited before the controller deadline, bypassing its timeout recovery. The independent [partial UI edit](partial.patch.gz) landed but the backend edit remained blocked. No completed reviews, FINAL or external audit. This is a failure, not a savings measurement. Follow-up 111975e extends the existing bounded repair path.
