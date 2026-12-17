# Chapter House • run 30

[Deliberator 8e7068c](https://github.com/keitamoustapha913/coding-collaborator/commit/8e7068ca4606631198106845875f174a2318bc30) completed seven requirements and fresh final verification. The independent browser and backend checks matched run 29. One manual planning retry was still necessary. Execution after approval was autonomous.

| Measure | [28](../twenty-eighth/README.md) | [29](../twenty-ninth/README.md) | [30](calls.csv) |
|---|---:|---:|---:|
| Tokens | 752,371 | 1,468,712 | 1,186,966 |
| Estimated API equivalent | $3.64 | $7.52 | $6.28 |
| First prompt through last response | 30m 25s | 50m 10s | 42m 47s |
| Active calls, overlaps counted once | 25m 00s | 42m 33s | 37m 02s |
| First prompt through approval | 8m 01s | 14m 27s | 14m 02s |
| Approval through last response | 22m 24s | 35m 43s | 28m 45s |
| Priced calls | 42/42 | 81/81 | 61/61 |
| Peak reported context | 29,863 | 40,207 | 34,359 |
| Reported compactions | 0 | 0 | 0 |
| Reviewed requirements plus fresh FINAL | 7 + 1 | 9 + 1 | 7 + 1 |
| Manual planning retries | 0 | 1 | 1 |
| Stops after approval | 0 | 0 | 0 |
| Original fields / structured readings | 12 / 4 | 119 / 19 | 98 / 15 |
| Standard independent replay | Pass | Pass | Pass |
| Birch enabled while Atlas pending | No | Yes | Yes |

Against run 29, run 30 saved 281,746 tokens (19.2%), an estimated $1.24 (16.5%) and 7m 24s (14.7%). Deltas use the unrounded ledgers. Compared with run 28, tokens were 57.8% higher and estimated cost was 72.3% higher. Run 28 lacked the explicit two-book agreement and failed that check.

## Where the difference came from

| Stage | Run 29 tokens | Run 30 tokens | Run 30 estimated USD |
|---|---:|---:|---:|
| Conversation and documents | 75,519 | 74,958 | 0.594 |
| Planning including recovery | 231,164 | 383,670 | 2.441 |
| Analysis and edits | 51,502 | 52,016 | 0.006 |
| Verification, mapping and repair advice | 595,261 | 296,135 | 0.049 |
| Execution review | 435,443 | 367,726 | 3.084 |
| Manager | 79,823 | 12,461 | 0.106 |
| Execution subtotal including FINAL | 1,162,029 | 728,338 | 3.244 |
| FINAL alone, included above | 94,293 | 109,403 | 0.581 |

Execution used 433,691 fewer tokens (37.3%). Verification accounted for 299,126 of the reduction. Planning consumed 152,506 additional tokens. The [ledger](calls.csv) reports 1,097,019 input tokens, including 3,840 cached, and 89,947 output tokens. Luna used 538,643 tokens across 34 calls ($0.076802). Astra used 648,323 tokens across 27 calls ($6.202232). These estimates use Deliberator’s recorded API equivalents. Elapsed time includes operator delays and excludes preparation and independent testing.

## Planning and autonomy

The two disposable fixtures started at tree `50c3317582f3c59dc39032e6e4252a3445346a32` with reviewed regressions. Installed dependencies were copied after checking manifests. The untouched Atlas journey passed. Discovery used a loopback preview and a fresh Deliberator home. The [operator inputs](inputs.txt) match run 29 byte for byte. Workspace writes and local server access were approved for checks. The latter also permits outbound connections.

Both documents required other books to remain cancellable during delays and after failures. Planning used 16 calls including two replay repair attempts. The controller returned to broader review. The [unresolved request](planning-stop.txt) concerned the actual expanded final checklist limits and separating an interrupted request from a stale approval conflict. I entered “retry planning” and confirmed. The resumed planner updated the journey and Astra approved it. No operator repair followed approval.

## Evidence and limits

All [98 required values](fields.json) were present in [15 observations](originals.json) before editing. [Two readings](sources.json) covering nine values came from another requirement. The process retried two incomplete cases. Baseline calls still grew from 47,564 to 64,580 tokens. Different plans produced different observation sets. These counts cannot establish identical internal coverage.

The manager intervened once when the controller flagged repeated verifier calls for R-005 after baseline collection. Its preservation check ran before edits and reopened after each writer, costing 64,235 tokens across three reviews. The [review history](reviews.json) shows five failed checks followed by successful corrections, including a final helper that initially conflated disabled and absent controls. The final attempt ran all three primary journeys, browser scenarios and independent backend checks. The [handoff flags](handoffs.csv) show correction hints for R-007 and FINAL. There was no recorded focused source review or shared isolated feature case. The results cannot attribute savings to each change individually.

## Independent replay

The [patch](feature.patch) reproduced the final three-file diff on another clean fixture. The [standard replay](replay.txt), [backend comparison](backend-parity.txt), [preservation checks](preservation.txt), [additional browser checks](followup.txt), [pending-button probe](pending30.txt) and [three further two-book scenarios](independent.txt) matched run 29 byte for byte. Backend, preservation and additional browser results also matched the original application. Birch cancellation worked after an Atlas failure, during a delayed failure and while a committed success response was delayed. The final product diff still matched the independently tested copy at completion.

To reproduce, use the [run 28 replay instructions](../twenty-eighth/README.md#independent-replay) with thirtieth and pending30.txt. Then use [run 29's independent probe](../twenty-ninth/README.md#independent-checks) unchanged.
