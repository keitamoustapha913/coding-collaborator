# Chapter House • run 57

**7/7 plus fresh FINAL, all six external checks matched. Autonomous after approval. Estimated cost below $3, time above 10 minutes.** Fresh tree 50c3317582f3c59dc39032e6e4252a3445346a32 and controller a10aa38. [Inputs](inputs.txt) follow run 40 plus one operator planning retry and confirmation. No post-approval intervention.

| After approval | Calls | Tokens | Estimated API equivalent | Elapsed |
|---|---:|---:|---:|---:|
| [53](../fifty-third/) | 43 | 859,120 | $3.1770 | 18m26s |
| [56](../fifty-sixth/) | 36 | 747,465 | $3.2285 | 14m18s |
| 57 | 40 | 796,590 | $2.7848 | 19m40s |

[Calls](calls.csv) measured from first prompt. Approval at 920,118 ms, last review ended at 2,100,084 ms. Before approval 25 calls used 547,245 tokens and $3.730155. Combined 65/65 calls priced, 1,343,835 reported tokens, $6.515001 and zero compactions. A timed-out verifier reported 49,290 tokens. Usage after its last update may be missing.

R-001 timed out after 240 seconds, reducing capacity to one worker during a 175-second retry. R-003 required a new mapping. FINAL repeated three reviewed groups and needed another run to verify rendered queue contents. The [audited patch](feature.patch.gz) matched the completed workspace. Independent audit time and cost excluded. The concurrency adjustment in 6096e34 was not active in this run.
