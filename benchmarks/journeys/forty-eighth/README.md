# Chapter House • run 48

**Blocked at FINAL.** All seven individual outcomes passed review. A separate clean audit passed. The application still lacked its required fresh integrated verification when the run stopped.

| After approval | Calls | Tokens | Estimated cost | Wall time | Result |
|---|---:|---:|---:|---:|---|
| [45](../forty-fifth/) | 36 | 652,835 | $2.3023 | 19m19s | Complete |
| [47](../forty-seventh/) | 46 | 932,507 | $3.9324 | 24m12s | Complete |
| 48 | 40 | 789,562 | $2.8274 | 19m07s | Blocked |

Controller 9cca0ff, fresh tree `50c3317582f3c59dc39032e6e4252a3445346a32`, four project regressions. [Inputs](inputs.txt) match run 40 plus one planning retry and its confirmation. The driver entered nine initial messages. The operator checked the recap, documents and scope, requested the retry, granted workspace-write and local-server and authorized execution. No further input before the blocker.

[Calls](calls.csv) use the first prompt epoch. Approval at 773,926 ms through last reviewer response at 1,920,731 ms includes original checks, edits, failed attempts, repairs and review. Discovery through planning used 406,584 tokens and $2.9601 in 12m54s. Overall 60 priced calls used 1,196,146 tokens and $5.7875 in 32m01s with zero compactions. Costs use configured prices. See [handoffs](handoffs.csv). The incomplete run cannot establish savings.

Two groups of original checks needed retries. Browser checks needed fixes for scope, missing imports, a stale view and competing response handlers. R-002, R-004 and R-005 had separately approved scripts of 11,467, 14,044 and 11,314 characters. Their total exceeded the controller's previous 32,000-character aggregate limit for 24 linked cases. R-005 reopened, spending another 81,806 tokens and $0.4184 over 175s before blocking. A separate reconstruction using saved inputs selected all three original scripts under 7b58a38. No integrated pass is attributed to the clean run.

The [patch](feature.patch.gz) changed three approved files. [Original readings](originals.json), [comparison fields](fields.json), [shared behavior](BEHAVIOUR.md) and [reviews](reviews.json) document coverage. The separate clean audit used the same patch, byte-checked at the blocker. [API](backend-parity.txt), [preservation](preservation.txt), [follow-up](followup.txt), [browser](replay.txt), [pending](pending48.txt) and [concurrent requests](independent.txt) all matched the run 38 reference.

## Separate recovery on 7b58a38

After preserving the blocked results, the operator restarted Deliberator, resumed session 1 and explicitly resolved FINAL with unchanged permissions and checks. All three components ran afresh and the [independent final review](recovery-review.json) approved the result. The application diff still matched the externally audited patch byte for byte. [Six additional calls](recovery.csv) used 128,427 tokens and $0.5434 over 6m45s including the resolution readback. Combined execution through recovery cost $3.3708 for 917,989 tokens and took 26m29s including the restart interval. This was an assisted recovery across versions.

## Isolated verification timing experiment

After recovery, the same approved scripts were run again on the unchanged workspace via the Codex command runner using the original grants. These timings exclude agent generation, primary commands, review and planning.

| Group | Cases | Serial | Up to three workers |
|---|---:|---:|---:|
| R-002 | 7 | 22.051s | 10.686s |
| R-004 | 6 | 20.067s | 8.465s |
| R-005 | 3 | 8.565s | 3.459s |
| FINAL supplement | 12 | 41.456s | 17.568s |
| Overall wall time | 28 | 92.139s | 40.180s |

An initial 38.115s attempt changed an inventory count because concurrent scratch directories were visible. After isolating directory scans, all four complete observation objects matched serial execution, including outputs and proof hashes. The application diff remained byte-identical. This single paired measurement shows a 56.4% reduction for these scripts only. Caching by the host and load may influence timing.
