# Chapter House • run 44

**Stopped at 6/7. No FINAL. Both post-approval targets missed.** Fresh tree `50c3317582f3c59dc39032e6e4252a3445346a32` with four regression checks and controller 0ec33a2. [Inputs](inputs.txt) match run 40. The driver supplied the first nine at matching prompts. The operator checked the recap, documents and scope, granted workspace-write and local-server, and authorized execution. No planning retry or post-approval intervention. The operator exited at the resolution prompt.

| After approval | Calls | Tokens | Estimated API equivalent | Elapsed | Result |
|---|---:|---:|---:|---:|---|
| [43](../forty-third/README.md) | 34 | 724,728 | $2.8853 | 21m04s | Complete |
| 44 | 53 | 1,140,030 | $4.1937 | 30m34s | Stopped |

Start 774,950 ms from the [calls](calls.csv) epoch through 2,608,972 ms at last response. [Handoffs](handoffs.csv) cover the full workflow. Discovery through planning took 12m55s, 354,696 tokens and $2.5069. Overall 71 calls took 43m29s, 1,494,726 tokens and $6.7005 using configured prices. No reported compactions. Generated plans differed and the incomplete run is a lower bound.

Backend and UI verification overlapped. Read-only suites still waited at procedure selection. The plan selected one fresh replay group but never executed FINAL. R-003 required an observation on the refreshed catalogue before navigating away. Review also required direct calls to the approved setup helpers across original and edited builds. One branch used aliases. The repair guard preserved the working setup and rejected edits to those lines. The manager exhausted retries. Reviews alone cost $3.5844. See [reviews](reviews.json), [originals](originals.json), [fields](fields.json) and [shared observations](BEHAVIOUR.md).

The outside audit on a separate clean tree used the byte-identical [patch](feature.patch.gz) checked again at stop. [API](backend-parity.txt), [preservation](preservation.txt), [follow-up](followup.txt), [browser](replay.txt), [pending](pending44.txt) and [concurrent requests](independent.txt) matched the run 38 reference. These checks do not replace the missing final review. Commits f448cab and 519f343 were made after launch and are unmeasured.
