# Chapter House • run 53

**Autonomous 7/7 plus fresh FINAL. All six external checks matched. Both post-approval targets missed.** Controller 16c311a, clean tree 50c3317582f3c59dc39032e6e4252a3445346a32. Same [inputs](inputs.txt) as run 40 and unchanged project regressions. Driver supplied the first nine messages. Operator checked recap, documents and scope, granted workspace and server permissions and approved execution. No planning retry or subsequent intervention.

| After approval | Calls | Tokens | Estimated API equivalent | Elapsed |
|---|---:|---:|---:|---:|
| [45](../forty-fifth/) | 36 | 652,835 | $2.3023 | 19m19s |
| [52](../fifty-second/) | 38 | ≥819,368 | ≥$3.1418 | 17m11s |
| 53 | 43 | 859,120 | $3.1770 | 18m26s |

[Calls](calls.csv) measured from first prompt. Approval at 564,121 ms, last review ended at 1,669,828 ms. Discovery through planning separately cost $2.045124 over 15 calls and 274,299 tokens. Total 58/58 priced, 1,133,419 tokens, $5.222117 and zero compactions. Run 52 excluded a timed-out model call so cost and token differences are uncertain.

The early FINAL draft finished in 220 seconds and was used. A backend script timed out on custom dispatch and a new script took 114 seconds. R-007 selected different original records when reviewed dependencies arrived, invalidating a 154-second draft and requiring 165 seconds of additional generation. Changes e0eed36 and 4cf4067 address those risks in subsequent runs.

Review accounted for $3.012625. FINAL required additional sign-in placement, second-member catalogue and logout response checks before approval. The [audited patch](feature.patch.gz) matched the final workspace byte for byte. Independent checks in a separate clean copy are excluded from controller timing and cost.
