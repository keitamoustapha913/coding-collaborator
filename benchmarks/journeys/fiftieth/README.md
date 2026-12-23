# Chapter House • run 50

**Stopped before edits. One manual resume reached 5/7. No final approval.** Controller 2ae55b8, fresh tree `50c3317582f3c59dc39032e6e4252a3445346a32`, four project regressions. [Inputs](inputs.txt) follow run 40 with one planning retry and confirmation, then one post-approval resume. A driver entered nine initial messages. The operator checked the recap, documents and scope, granted workspace-write and local-server and authorized execution.

| After approval | Calls | Tokens | Estimated API equivalent | Elapsed | Result |
|---|---:|---:|---:|---:|---|
| [45](../forty-fifth/) | 36 | 652,835 | $2.3023 | 19m19s | Autonomous completion |
| [47](../forty-seventh/) | 46 | 932,507 | $3.9324 | 24m12s | Autonomous completion |
| [49](../forty-ninth/) | 50 | 1,057,857 | $4.1846 | 27m01s | Assisted completion |
| [50 initial](blocked/calls.csv) | 8 | 111,677 | $0.0711 | 2m56s | Missing original field |
| [50 cumulative](calls.csv) | 89 | ≥2,155,666 | ≥$7.6780 | 57m44s | Assisted, blocked |

Approval was at 1,393,343 ms from the first prompt. Initial stop at 1,569,030 ms followed three attempts to capture R-005.preserve2 retryAlert. The operator resumed before any edits. The cumulative row includes that time and the operator gap to the last call ending at 4,856,999 ms. A speculative FINAL draft timed out after 240 seconds without token or price telemetry. No compactions recorded. Planning and earlier phases separately used 30 calls, 655,403 tokens and $3.5402 in 23m13s. Total measured usage was at least 2,811,069 tokens and $11.2182.

Review identified two product corrections, row alignment during failure and HTTP status handling for non-JSON errors. Dependency changes invalidated prepared scripts. R-007's aggregate check duplicated earlier scenarios. After several coverage repairs all three primary commands and both supplemental cases passed, but the 29,945-character supplement exceeded the 24,000-character replay storage limit. The manager exhausted recovery. [Reviews](reviews.json) and [handoffs](handoffs.csv) cover the assisted attempt. The independent clean replay of the [last patch](feature.patch.gz) matched all six external references, including [concurrent actions](independent.txt). This does not substitute for R-007, inventory review or fresh FINAL.

Separately, on the saved run 48 workspace, running the same three planned suites with retry keys took 50.031s serial and 21.242s with three workers. Outputs and proofs matched for each suite. This isolated measurement is excluded from delivery totals. No full-run savings are inferred.
