# Chapter House • run 39

**Deliberator completed autonomously. Independent verification found two behavior differences.** [Controller fa1b2ff](https://github.com/keitamoustapha913/coding-collaborator/commit/fa1b2ff) ran live Luna and Astra agents through discovery, documents, planning, implementation and fresh FINAL. No intervention, manual code edit, restart or controller change occurred after approval. All seven requirements passed internal review. Four of six external report groups matched run 38.

## Comparison

| Measure | [32](../thirty-second/README.md) | [36](../thirty-sixth/README.md) | [37](../thirty-seventh/README.md) | [38](../thirty-eighth/README.md) | [39](calls.csv) |
|---|---:|---:|---:|---:|---:|
| Recorded tokens | 1,304,649 | 1,764,488 | ≥1,912,517 | ≥1,237,899 | 1,305,523 |
| Estimated API equivalent, rounded | $6.06 | $7.37 | ≥$8.82 | ≥$5.85 | $6.10 |
| First prompt through last response | 47m 35s | 53m 21s | 64m 14s | 48m 01s | 60m 26s |
| Active calls, overlaps counted once | 40m 02s | 43m 37s | 51m 16s | 37m 42s | 54m 16s |
| Priced calls / calls | 72/72 | 88/88 | 96/97 | 67/68 | 69/69 |
| Stops after approval | 0 | 3 | 0 | 1 | 0 |

Elapsed time increased 12m 25s (25.9%) against assisted run 38. Run 39 used 67,624 more tokens and $0.257184 more than the **recorded portion** of run 38. The missing manager call prevents an exact overall comparison. Against run 37, run 39 used at least 31.7% fewer tokens and 30.8% less estimated cost. Run 32 used 874 fewer tokens and finished nearly 13 minutes faster. Costs are estimates using Deliberator’s configured rates. Times include operator response delays and exclude fixture preparation and the separate audit.

For a fully metered comparison from the first baseline call onward, removing all manager calls from both runs, run 39 used 940,586 tokens and $3.285633 versus 952,163 and $3.817807. This subset saved 1.2% and 13.9%. It excludes all three run 39 manager calls (52,623 tokens, $0.440664).

| Stage | Run 38 tokens | Run 39 tokens |
|---|---:|---:|
| Discovery, discussion and documents | 74,541 | 75,378 |
| Planning | 197,354 | 236,936 |
| Execution before first FINAL call | ≥822,158 | 898,944 |
| FINAL through completion | 143,846 | 94,265 |

FINAL used 34.5% fewer tokens. Execution reviewers cost $2.911 versus $3.742 in run 38. Across all stages Astra used 619,665 tokens in 28 calls ($5.99076), Luna 685,858 in 41 ($0.11238). Reported peak context was 39,773 with 7,680 cached tokens, 143,509 output tokens and no reported compactions. All calls reported usage. The [ledger](calls.csv) records model call success separately from verification outcomes.

## Understanding and execution

The [15 inputs](inputs.txt) matched run 38 byte for byte. Approval came at 10m 58s after workspace write and local server permissions with network disclosure. The documents retained ownership, 409 conflicts, cancelled history, queue refresh, book release, independent cancellations, normal lending and authentication. The plan covered stale actions. The original prompt did not specify a precise width ratio or require a particular stale-conflict message.

The reviewer enforced the proposed three-quarter and one-quarter request row layout as an exact 3:1 ratio. The editor changed the layout, and verification measured it. R-001 required three manager redirects after rejected supplemental case structures. Its 16 verifier calls took 30m 41s of summed call time and used 308,635 tokens ($0.061). This is a more promising speed target than shortening discovery. The controller also requested actual cancellation of the second book after failure and during delay.

All seven outcomes were approved without reopening. FINAL freshly ran R-006 and R-007. R-003 recorded one new scratch SQLite file with its containing entry absent before controller cleanup. [Behaviour hints](BEHAVIOUR.md) were present in 26 [handoffs](handoffs.csv). No manager timeout occurred, so the new timeout fallback was not exercised. This run cannot isolate the effect of each improvement.

## Independent audit

Both clean copies started at tree `50c3317582f3c59dc39032e6e4252a3445346a32` with reviewed regressions and identical dependency manifests. Only installed dependencies were reused. Fresh state, public loopback discovery and disposable test accounts and SQLite were used. All [85 required fields](fields.json) were present in [11 original observations](originals.json). The [patch](feature.patch.gz) applied cleanly to the second copy and matched the completed live diff. Only api/requests.py, ui/api.ts and ui/pages/Mine.tsx changed.

The [backend](backend-parity.txt), [preservation](preservation.txt), [follow-up](followup.txt) and [busy button](pending39.txt) reports matched run 38 byte for byte. The first three also matched the original application. All three [standard runner commands](replay.txt) and backend parity passed. Two groups failed the unchanged independent expectations despite the [internal approvals](reviews.json).

* **Stale cancellation.** After Liv approved Coral, Ada’s stale cancellation returned 409 and the row immediately showed approved without Cancel. The historical extra browser journey waited for a visible alert and timed out twice at line 54. The plan accepted reconciliation alone. A diagnostic continuation verified the later interruption, retry, rebooking and history checks.
* **Immediate retry.** In modes 0 and 1 of the independent check, a simulated 409 left Atlas pending. The app required reload before offering Cancel again. Both modes failed the historical immediate retry expectation. Birch still cancelled and persisted in both diagnostic continuations. [Mode 2](independent.txt) passed with both real cancellations committed.

See [failure excerpts and diagnostic results](audit.txt). The separate [diagnostic patch](diagnostics.patch.gz) defers the failed assertions until the remaining actions have been inspected. The diagnostics still fail those assertions. They did not feed back into the live session or replace the original checks.

Follow [run 28’s replay instructions](../twenty-eighth/README.md#independent-replay) with thirty-ninth and pending39.txt. Run [the three independent probes](../twenty-ninth/README.md#independent-checks) separately so the first failure does not hide the rest. Apply the decompressed diagnostic patch only to copies of extra.mjs and independent.mjs after recording the original results.
