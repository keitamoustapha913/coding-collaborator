# Chapter House • run 34

[Deliberator 0715545](https://github.com/keitamoustapha913/coding-collaborator/commit/0715545) completed discovery, specification, blueprint, planning, implementation and fresh final verification with live Luna and Astra agents. All seven requirements passed review. Planning recovered automatically. One manual resume was needed after approval.

| Measure | [30](../thirtieth/README.md) | [31](../thirty-first/README.md) | [32](../thirty-second/README.md) | [33](../thirty-third/README.md) | [34](calls.csv) |
|---|---:|---:|---:|---:|---:|
| Tokens | 1,186,966 | 1,303,959 | 1,304,649 | 2,232,301 | 1,998,028 |
| Estimated API equivalent | $6.28 | $5.88 | $6.06 | $11.21 | $10.09 |
| First prompt through last response | 42m 47s | 41m 46s | 47m 35s | 70m 58s | 67m 31s |
| Active calls, overlaps counted once | 37m 02s | 34m 16s | 40m 02s | 62m 18s | 57m 52s |
| First prompt through approval | 14m 02s | 12m 24s | 15m 00s | 33m 35s | 13m 21s |
| Approval through last response | 28m 45s | 29m 22s | 32m 35s | 37m 23s | 54m 10s |
| Priced calls | 61 | 63 | 72 | 102 | 98 |
| Planning interventions beyond routine approvals | 1 | 0 | 0 | 3 | 0 |
| Stops after approval | 0 | 0 | 0 | 2 | 1 |
| Reviewed requirements plus fresh FINAL | 7 + 1 | 7 + 1 | 7 + 1 | 7 + 1 | 7 + 1 |
| Standard and concurrent independent checks | Pass | Pass | Pass | Pass | Pass |

Against run 33, the savings were 234,273 tokens (10.5%), $1.12 estimated (10.0%) and 3m 26s (4.8%). Against run 32, tokens increased 53.1%, estimated cost rose 66.4% and elapsed time rose 41.9%. Times include operator responses and exclude fixture preparation. Deltas use unrounded ledgers. Costs cover Deliberator calls using the configured rates. Actual billing and operator costs were not measured.

## Where the savings came from

| Stage | Run 33 tokens | Run 34 tokens | Change |
|---|---:|---:|---:|
| Discovery, discussion and documents | 74,862 | 74,981 | +119 |
| Planning | 1,026,054 | 249,799 | −776,255 |
| Execution before FINAL | 925,193 | 1,252,911 | +327,718 |
| FINAL including corrections | 206,192 | 420,337 | +214,145 |

Through approval, usage fell 70.5% to 324,780 tokens and the estimate fell from $6.29 to $2.70. There were four planner and four plan review calls, down from 26 and ten. The reviewer requested targeted corrections twice. Both documents retained ownership, conflict handling and independent cancellation during delays and failures. The same outcomes had different IDs in places and different verification procedures. One run cannot establish how much each change saved.

After approval, usage rose 47.9% to 1,673,248 tokens and estimated cost rose from $4.93 to $7.40. The [ledger](calls.csv) records 1,850,738 input tokens including 46,069 cached, 147,290 output, peak context of 50,203 and zero reported compactions. Astra used 1,030,532 tokens across 39 calls ($9.961) and Luna used 967,496 across 59 ($0.130). The 44 verifier calls cost $0.108 and the 22 execution reviewer calls cost $6.463.

## Autonomy and review

The first 15 [operator inputs](inputs.txt) matched run 32, including normal authorization for workspace writes and local server access, which also allows outbound connections. The only extra input was a resume. The original backend check expected only Birch in Ada's history after approving Birch, although Atlas had been approved earlier. Deliberator held the affected backend edit while interface edits proceeded. The retry succeeded without operator edits or changes to requirements. All [105 required fields](fields.json) were present across [16 original observations](originals.json). The independent inventory audit ran, but the plan did not request the separate file-hash capture that blocked run 33.

The [recovery log](recovery.txt) records repeated startup validation and repair attempts on R-001. R-002 selected the already active Catalogue after login and waited for a request that never came. A peer warning to R-005 was logged. Delivery and its effect are unconfirmed. The [behaviour map](BEHAVIOUR.md) included the example of Ben refreshing before waiting for Request. Such hints did not prevent all stale views. R-007 also needed repairs to browser status reading and reporting.

FINAL used 13 calls, including seven Astra reviews costing $2.757. Its first supplemental execution used a stale second librarian queue. Two later successful executions were rejected for incomplete evidence before the fourth passed. The [reviews](reviews.json) cover 20 execution records. No [handoff](handoffs.csv) used prior source review. Across the three successful FINAL executions, none of the nine case proofs matched between adjacent attempts. There is no evidence of a saving from incremental review here.

## Independent replay

Two clean fixtures with reviewed regressions began at tree 50c3317582f3c59dc39032e6e4252a3445346a32. Installed dependencies were copied after manifest comparison. Live discovery used a fresh Deliberator home and public loopback preview. The untouched Atlas flow passed. Signed-in tests used disposable local accounts and SQLite.

The [generated patch](feature.patch.gz) passed Git whitespace checks and reproduced all three changed files byte for byte. The independent replay ran on the second fixture during late verification, with no results supplied to agents. The final patch was compared again after completion. The [standard](replay.txt), [backend](backend-parity.txt), [preservation](preservation.txt), [follow-up](followup.txt), [button state](pending34.txt) and [concurrent](independent.txt) reports matched run 33 byte for byte. Backend, preservation and follow-up also matched the untouched app.

Decompress the patch with `gzip -dc feature.patch.gz` before applying it. Follow [run 28's replay instructions](../twenty-eighth/README.md#independent-replay) with thirty-fourth and pending34.txt, then run [all three independent probes](../twenty-ninth/README.md#independent-checks).
