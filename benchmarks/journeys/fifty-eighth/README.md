# Chapter House • run 58

**Blocked at FINAL despite 7/7 individual approvals.** Fresh tree 50c3317582f3c59dc39032e6e4252a3445346a32 and controller b6981b4. [Inputs](inputs.txt) follow run 40 plus one operator planning retry and confirmation. No post-approval intervention.

| After approval | Calls | Tokens | Estimated API equivalent | Elapsed | Outcome |
|---|---:|---:|---:|---:|---|
| [56](../fifty-sixth/) | 36 | 747,465 | $3.2285 | 14m18s | Complete |
| [57](../fifty-seventh/) | 40 | 796,590 | $2.7848 | 19m40s | Complete |
| 58 | 79 | ≥1,921,057 | ≥$6.3538 | 51m14s | Blocked |

[Calls](calls.csv) measured from first prompt. Approval at 1,242,903 ms, last call ended at 4,316,478 ms. Before approval 34 calls used 839,903 tokens and $5.267134. Combined 112/113 calls priced, 2,760,960 known tokens, $11.620961 and zero compactions. A 240-second R-007 draft timeout returned no usage.

The plan specified direct browser debugging while authors also received Playwright guidance. Reviewer corrections required a new browser setup. The dependent suite repeated prerequisite work. FINAL requested omitted replay scripts to assess the actual assertions and exhausted correction attempts. This run does not establish a speed benefit from the medium authoring route. The separate six-check audit matched and its [patch](feature.patch.gz) matched the blocked workspace. External checks are excluded from cost and elapsed measurements and cannot substitute for FINAL. Follow-up fixes 0a8d328, d5f04a4 and f57bc74 were not active.
