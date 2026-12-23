# Chapter House • run 60

**Blocked at 7/8 before FINAL.** Fresh tree 50c3317582f3c59dc39032e6e4252a3445346a32 and controller bbc62fa. [Inputs](inputs.txt) follow run 40 with one planning retry and confirmation plus one planning approval for temporary supplemental browser testing through the runner's installed browser library. No intervention after approval.

| After approval | Calls | Tokens | Estimated API equivalent | Elapsed | Outcome |
|---|---:|---:|---:|---:|---|
| [57](../fifty-seventh/) | 40 | 796,590 | $2.7848 | 19m40s | Complete |
| [59](../fifty-ninth/) | 40 | 758,609 | $2.4827 | ~12m10s | Blocked |
| 60 | 51 | 1,228,122 | $4.7086 | 17m56s | Blocked |

[Calls](calls.csv) measured from first prompt. Approval at 898,815 ms, last call ended at 1,974,885 ms. Before approval 22 calls used 454,250 tokens and $3.358085. Combined 73/73 calls priced, 1,682,372 tokens, $8.066644 and zero compactions.

Two browser reviewers asked for relative placement omitted from the original field list. The aggregate R-008 review could not see complete recovery observations and setup details, exhausting retries. A separate replay of the context selection with 761cc11 delivered all seven reports without truncation. No changes were applied to the live controller. The six independent checks matched and the [audited patch](feature.patch.gz) matched the blocked workspace. External checks are excluded from timing and do not replace FINAL.
