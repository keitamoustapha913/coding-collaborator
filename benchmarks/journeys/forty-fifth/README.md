# Chapter House • run 45

**7/7 plus fresh FINAL, autonomous after approval. Cost passed. Time missed.** Controller 48f5a24, fresh tree `50c3317582f3c59dc39032e6e4252a3445346a32`, four project regressions. [Inputs](inputs.txt) match run 40. A driver entered the first nine at matching prompts. The operator reviewed the recap, documents and scope, granted workspace-write and local-server, then authorized execution. Zero blockers, clarifications, extra grants or manual result entries after authorization.

| After approval | Calls | Tokens | Estimated API equivalent | Elapsed | Result |
|---|---:|---:|---:|---:|---|
| [43](../forty-third/README.md) | 34 | 724,728 | $2.8853 | 21m04s | Complete |
| [44](../forty-fourth/README.md) | 53 | 1,140,030 | $4.1937 | 30m34s | Stopped |
| 45 | 36 | 652,835 | $2.3023 | 19m19s | Complete |

[Calls](calls.csv) use the first prompt epoch. Approval was at 625,446 ms. Last review ended at 1,784,584 ms. Execution includes observation of the original project, edits, failed checks, repairs, review and FINAL. Outside audit excluded. Costs use configured prices. Discovery through planning took 10m25s, 291,731 tokens and $2.4406. Overall 52 calls took 29m45s, 944,566 tokens and $4.7430 with zero compactions. See [handoffs](handoffs.csv). Execution used 9.9% fewer tokens and cost 20.2% less than run 43. Different plans and model variability limit causal attribution.

Two original drafts started 6 ms apart and took 83.6 and 86.2 seconds. Retries brought the interval before the first analyst to 314 seconds. Three verifier calls overlapped after editing. Reviews accounted for $2.1907. FINAL took 451 seconds from first final draft to approval. R-003 and R-005 ran afresh. The first supplemental check lacked valid comparison records and assumed matching list order. Luna corrected the verifier and the final reviewer accepted the new evidence.

The [patch](feature.patch.gz) changed the three approved files. [Original readings](originals.json), [comparison fields](fields.json), [shared behavior](BEHAVIOUR.md) and [reviews](reviews.json) document coverage. The separate clean audit used the same patch, byte-checked at completion. [API](backend-parity.txt), [preservation](preservation.txt), [follow-up](followup.txt), [browser](replay.txt), [pending](pending45.txt) and [concurrent requests](independent.txt) all matched the run 38 reference.
