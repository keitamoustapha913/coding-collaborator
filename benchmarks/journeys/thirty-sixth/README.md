# Chapter House • run 36

**The clean run stopped before completion.** [Deliberator acfdee8](https://github.com/keitamoustapha913/coding-collaborator/commit/acfdee8) ran live Luna and Astra agents on a fresh fixture. The first stop occurred after 49 calls, with five of seven requirements approved. Completing the session required three operator interventions, including one change in a temporary controller copy. This report contains only benchmark artifacts.

| Measure | [32](../thirty-second/README.md) | [33](../thirty-third/README.md) | [34](../thirty-fourth/README.md) | [35](../thirty-fifth/README.md) | [36](calls.csv) |
|---|---:|---:|---:|---:|---:|
| Tokens | 1,304,649 | 2,232,301 | 1,998,028 | 2,008,494 | 1,764,488 |
| Estimated API equivalent | $6.06 | $11.21 | $10.09 | $8.93 | $7.37 |
| First prompt through last response | 47m 35s | 70m 58s | 67m 31s | 63m 35s | 53m 21s |
| Active calls, overlaps counted once | 40m 02s | 62m 18s | 57m 52s | 49m 41s | 43m 37s |
| Priced calls | 72 | 102 | 98 | 93 | 88 |
| Approved requirements plus fresh FINAL | 7 + 1 | 7 + 1 | 7 + 1 | 8 + 1 | 7 + 1 |
| Stops after approval | 0 | 2 | 1 | 2 | 3 |

Assisted totals fell by 244,006 tokens (12.1%), $1.56 (17.5%) and 10m 14s (16.1%) against assisted run 35. Percentages use unrounded ledgers. These are elapsed times including operator delays, excluding fixture preparation and post-run reporting. Prices use Deliberator’s configured rates. Actual bills, operator costs and independent tests are outside the cost estimate. Run 32 remains a stronger autonomous reference.

## Shared understanding and work distribution

The [15 inputs through approval](inputs.txt) matched run 35 byte for byte. The documents grouped cancellation with persistent history. They retained the ownership rule, 409 conflicts, book release, queue refresh, independent actions during delays and failures, authentication, existing lending and the three-file limit. Deliberator revised two outcomes and the browser plan automatically. The operator approved workspace writes and local server access with the network disclosure. Approval came at 9m 39s.

| Stage | Run 35 tokens | Run 36 tokens |
|---|---:|---:|
| Discovery, discussion and documents | 74,925 | 74,780 |
| Planning | 147,559 | 143,961 |
| Execution before FINAL, including recovery | 607,401 | 758,397 |
| FINAL through completion, including recovery | 1,178,609 | 787,350 |

The first FINAL call began at 33m 41s, after 977,138 tokens and $4.45. Before FINAL, tokens increased 17.7%. FINAL and its recovery used 33.2% fewer tokens and still accounted for 44.6% of the total. The run 36 plan prescribed fresh R-002 and R-003 browser scenarios and correlation with separate backend evidence. It did not schedule the same saved component replays as run 35. This run cannot isolate the effect of the replay fix or demonstrate that the previous failure was eliminated in a live run.

Across the [ledger](calls.csv), Astra used 781,872 tokens in 35 calls ($7.243) and Luna used 982,616 in 53 ($0.123). Execution reviewers used $4.144, managers $1.277 and verifiers $0.102. There were 19,200 cached input tokens, 98,083 output tokens, a reported peak context of 42,012 and zero reported compactions. See [handoffs](handoffs.csv) and [review records](reviews.json). The ledger’s ok field describes model calls, independent of check outcomes.

## Autonomy

| Point | Calls | Tokens | Estimate | Elapsed |
|---|---:|---:|---:|---:|
| First stop, R-002 | 49 | 862,571 | $3.80 | 28m 00s |
| Same blocker after clarification | 51 | 883,727 | $3.92 | 28m 30s |
| FINAL evidence mapping blocked | 74 | 1,457,541 | $6.00 | 41m 41s |
| Assisted completion | 88 | 1,764,488 | $7.37 | 53m 21s |

[Recovery inputs](recovery.txt) are separate from routine approvals. No operator edited Chapter House or its tests.

1. An undefined placeholder stopped a browser scenario. The setup guard protected the entire line containing a JavaScript click helper named `start`, including the faulty assertion. Other independent tasks continued. The operator requested separate statements, a distinct helper name and an actual alert assertion.
2. The manager accepted the clarification but immediately exhausted its old repair strategy limit. In a separate copy of the same controller, the operator added only `delete t.repairStrategy` immediately after `t.escalations = 0` in the blocker clarification path in src/delivery/control.ts. The operator resumed the same session and repeated the clarification. Luna regenerated the check, which passed independent review. This temporary change stayed in effect for the rest of the session.
3. FINAL demonstrated the behavior, but five evidence links pointed to the wrong scenarios. The agent could edit numbered script lines while the links lived in separate structured data. Repeated repair attempts yielded no edit. The operator supplied the reviewer’s mappings and requested fresh generation. Deliberator then recovered from missing structured comparisons and an inequality reported as equality. The final reviewer accepted three primary journeys and eleven supplemental cases. All five corrections are present in the last review record.

The next changes worth testing are narrower setup protection, a bounded fresh repair after a substantive clarification and a direct way to correct evidence links while preserving working tests. A valid link must still identify a real observation.

## Independent verification

Two fixtures started at tree `50c3317582f3c59dc39032e6e4252a3445346a32` with reviewed regressions and matching dependency manifests. The live session used fresh state, public loopback discovery and disposable test accounts and SQLite. All [76 required fields](fields.json) were present across [11 original observations](originals.json), compared with 128 across 17 in run 35. The evidence plans differed. See the [behaviour map](BEHAVIOUR.md).

The independent copy recorded original behavior before edits. The [patch](feature.patch.gz) applied cleanly and matched the live diff at the first stop and completion. Only api/requests.py, ui/api.ts and ui/pages/Mine.tsx changed. The [standard](replay.txt), [backend](backend-parity.txt), [preservation](preservation.txt), [follow-up](followup.txt), [busy button](pending36.txt) and [concurrent cancellation](independent.txt) reports matched run 35 byte for byte. Backend, preservation and follow-up also matched the original application. This establishes parity on those scenarios only.

Decompress with `gzip -dc feature.patch.gz`. Follow [run 28’s replay instructions](../twenty-eighth/README.md#independent-replay) with thirty-sixth and pending36.txt and include [all three independent probes](../twenty-ninth/README.md#independent-checks).
