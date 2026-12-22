# Chapter House • run 47

**7/7 plus fresh FINAL, autonomous after approval. Both efficiency targets missed.** Controller 328e824, clean tree `50c3317582f3c59dc39032e6e4252a3445346a32`, four project regressions. [Inputs](inputs.txt) match run 40. The driver entered nine initial messages at matching prompts. The operator checked the recap, documents and scope, granted workspace-write and local-server and authorized execution. Zero blockers, clarifications, further grants or manual results after approval.

| After approval | Calls | Tokens | Estimated cost | Wall time | Result |
|---|---:|---:|---:|---:|---|
| [45](../forty-fifth/) | 36 | 652,835 | $2.3023 | 19m19s | Complete |
| [46](../forty-sixth/) | 40 | ≥761,448 | ≥$2.8325 | 29m59s | Stopped |
| 47 | 46 | 932,507 | $3.9324 | 24m12s | Complete |

[Calls](calls.csv) use the first prompt epoch. Approval at 403,368 ms through last review at 1,855,257 ms includes original checks, edits, failed attempts, repairs, reviews and fresh FINAL. The separate audit is excluded. Discovery through planning used 215,821 tokens and $1.4655 in 6m43s. Overall 60 priced calls used 1,148,328 tokens and $5.3978 at configured prices in 30m55s with zero compactions. See [handoffs](handoffs.csv).

Three original verifier drafts started within one second. The first analyst started 101s after approval versus 314s in run 45. The early FINAL draft overlapped other checks but needed corrections. R-003 rewrote the standalone verifier twice for stored-row comparisons and session handling. FINAL repeated four groups, including after a broken retry and missing evidence for history order, reload and a stale request. Reviews cost $3.7320 including four FINAL calls. The plans and generated scripts vary across runs. Changes after 328e824 are excluded.

The [patch](feature.patch.gz) changed three approved files. [Original readings](originals.json), [comparison fields](fields.json), [shared behavior](BEHAVIOUR.md) and [reviews](reviews.json) document coverage. The separate clean audit used the same patch, byte-checked at completion. [API](backend-parity.txt), [preservation](preservation.txt), [follow-up](followup.txt), [browser](replay.txt), [pending](pending47.txt) and [concurrent requests](independent.txt) all matched the run 38 reference.
