# Chapter House • run 49

**7/7 individual outcomes. FINAL blocked, then passed after a manual resume. Neither efficiency target met.** Controller 3d8bd13, fresh tree `50c3317582f3c59dc39032e6e4252a3445346a32`, four project regressions. [Inputs](inputs.txt) match run 40. A driver entered nine initial messages. The operator checked the recap, documents and scope, granted workspace-write and local-server and authorized execution. No planning retry or further input until the blocker.

| After approval | Calls | Tokens | Estimated cost | Wall time | Result |
|---|---:|---:|---:|---:|---|
| [45](../forty-fifth/) | 36 | 652,835 | $2.3023 | 19m19s | Autonomous completion |
| [47](../forty-seventh/) | 46 | 932,507 | $3.9324 | 24m12s | Autonomous completion |
| [48](../forty-eighth/) | 40 | 789,562 | $2.8274 | 19m07s | Blocked |
| 49 | 45 | 897,782 | $3.3289 | 20m19s | Blocked |
| 49 including recovery | 50 | 1,057,857 | $4.1846 | 27m01s | Assisted completion |

[Calls](calls.csv) use the first prompt epoch. Approval at 678,998 ms through last reviewer response before the blocker at 1,898,047 ms includes original checks, edits, failed attempts, repairs and review. Discovery through planning used 304,566 tokens and $1.8945 in 11m19s. Overall before recovery 62 priced calls used 1,202,348 tokens and $5.2233 in 31m38s with zero compactions. Costs use configured prices. See [handoffs](handoffs.csv).

Original readings took over five minutes. Two early scripts were regenerated after identical original records changed priority order. A backend check referenced a variable local to a different function. Two overlapping response handlers needed correction. FINAL accepted its early draft, then required a selector and fixture correction. A fresh R-007 replay hit a missing read-only mount during command startup. Later controller fixes are excluded from this run.

The operator entered “resume implementation” at 1,916,726 ms without changing permissions or source. [Five additional calls](recovery.csv) used 160,075 tokens and $0.8557. [Fresh FINAL](recovery-review.json) passed at 2,300,228 ms. Reviews accounted for $3.9334 after approval including recovery. All 67 calls priced, zero compactions.

The [patch](feature.patch.gz) changed three approved files. [Original readings](originals.json), [comparison fields](fields.json), [shared behavior](BEHAVIOUR.md) and [reviews](reviews.json) document coverage. The separate clean audit used the same patch, byte-checked at both endpoints. [API](backend-parity.txt), [preservation](preservation.txt), [follow-up](followup.txt), [browser](replay.txt), [pending](pending49.txt) and [concurrent requests](independent.txt) all matched the run 38 reference.
