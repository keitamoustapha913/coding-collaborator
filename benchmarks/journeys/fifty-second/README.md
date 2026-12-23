# Chapter House • run 52

**Autonomous 6/6 plus fresh FINAL, all six external audits matched. Both post-approval targets missed.** Controller 2b859e9, fresh tree `50c3317582f3c59dc39032e6e4252a3445346a32`, four project regressions. [Inputs](inputs.txt) match run 40. The driver entered nine initial messages. The operator checked the recap, documents and scope, granted workspace-write and local-server and authorized execution. No planning retry or subsequent intervention.

| After approval | Calls | Tokens | Estimated API equivalent | Elapsed | Result |
|---|---:|---:|---:|---:|---|
| [45](../forty-fifth/) | 36 | 652,835 | $2.3023 | 19m19s | Autonomous completion |
| [47](../forty-seventh/) | 46 | 932,507 | $3.9324 | 24m12s | Autonomous completion |
| [51 initial](../fifty-first/blocked/) | 38 | 730,406 | $2.6098 | 12m11s | Blocked at 6/8 |
| 52 | 38 | ≥819,368 | ≥$3.1418 | 17m11s | Autonomous completion |

[Calls](calls.csv) use the first prompt epoch. Approval at 498,877 ms, last review at 1,530,128 ms. Planning and earlier phases separately used 15 calls, 255,901 tokens and $1.9687 in 8m19s. No compactions. A speculative FINAL draft started at 648,508 ms and timed out after 240,003 ms with no usage reading. Totals of 1,075,269 tokens and $5.1104 across 52 priced calls exclude it.

The last individual review ended 7m14s after approval. Re-authoring FINAL consumed another 231 seconds. Eight isolated cases defined a comparison helper without invoking it. Later review required direct queue and independent busy-state observations. The eventual check replayed R-003 and R-004 afresh and supplied new supplemental evidence. No intermediate suite requested standalone replay. See [handoffs](handoffs.csv), [originals](originals.json) and [reviews](reviews.json).

The [final patch](feature.patch.gz) matched the clean external replay byte for byte. API, preservation, follow-up, browser, pending and concurrent outputs all matched run 38. Separate auditing did not supply Deliberator with evidence.
