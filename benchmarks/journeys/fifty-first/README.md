# Chapter House • run 51

**6/8 before the first stop. Cost below target at that point, time missed. Assisted continuation stopped at 7/8 without FINAL.** Controller 2312256, fresh tree `50c3317582f3c59dc39032e6e4252a3445346a32`, four project regressions. [Inputs](inputs.txt) follow run 40 with two planning retries and confirmations. The driver entered nine initial messages. The operator checked the recap, documents and scope, granted workspace-write and local-server and authorized execution. Discovery produced eight requirements, separating cancellation history from availability.

| After approval | Calls | Tokens | Estimated API equivalent | Elapsed | Result |
|---|---:|---:|---:|---:|---|
| [45](../forty-fifth/) | 36 | 652,835 | $2.3023 | 19m19s | Autonomous completion |
| [49](../forty-ninth/) | 50 | 1,057,857 | $4.1846 | 27m01s | Assisted completion |
| [50 cumulative](../fiftieth/) | 89 | ≥2,155,666 | ≥$7.6780 | 57m44s | Assisted, blocked |
| [51 initial](blocked/calls.csv) | 38 | 730,406 | $2.6098 | 12m11s | Blocked at R-005 |
| [51 cumulative](calls.csv) | 72 | 1,715,320 | $6.4744 | 36m14s | Assisted, blocked at R-008 |

Approval was at 1,201,866 ms from the first prompt. Initial stop at 1,932,487 ms. Reviewer corrections included direct backend comparisons, reload assertions and the normal approval scenario. The missing scenario could not be selected by the link editor. The operator restarted with controller 211e858 and explicitly requested the missing approval check inside the first case. R-005 then passed after further review. The assisted row includes all calls and the restart gap until the last review at 3,376,283 ms. No compactions. Planning and earlier phases separately used 29 calls, 657,306 tokens and $4.7290 in 20m02s. Total 2,372,626 tokens and $11.2034.

R-008 required a fresh repeat of R-003. The generated reimplementation missed exact integer boundaries and storage transitions. The manager exhausted recovery. See [reviews](reviews.json) and [handoffs](handoffs.csv). The [patch](feature.patch.gz) remained identical to the separate clean replay and matched all six external references. These checks do not replace the missing integration proof or fresh FINAL. No completion savings inferred.
