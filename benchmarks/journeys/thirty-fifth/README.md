# Chapter House • run 35

**The clean run blocked at FINAL.** [Deliberator 458223c](https://github.com/keitamoustapha913/coding-collaborator/commit/458223c) completed all eight requirements with live Luna and Astra calls. Completion required two operator interventions and a temporary diagnostic version of the controller. No changes to Deliberator ship with this report. Use the assisted total to account for the whole exercise. It cannot establish autonomous end-to-end savings.

| Measure | [32](../thirty-second/README.md) | [33](../thirty-third/README.md) | [34](../thirty-fourth/README.md) | 35 at first stop | [35 including recovery](calls.csv) |
|---|---:|---:|---:|---:|---:|
| Tokens | 1,304,649 | 2,232,301 | 1,998,028 | 1,522,858 | 2,008,494 |
| Estimated API equivalent | $6.06 | $11.21 | $10.09 | $6.78 | $8.93 |
| First prompt through last response | 47m 35s | 70m 58s | 67m 31s | 44m 30s | 63m 35s |
| Active calls, overlaps counted once | 40m 02s | 62m 18s | 57m 52s | 34m 58s | 49m 41s |
| Priced calls | 72 | 102 | 98 | 70 | 93 |
| Reviewed requirements | 7/7 | 7/7 | 7/7 | 8/8 | 8/8 |
| Fresh FINAL accepted | Yes | Yes | Yes | No | Yes |
| Stops after approval | 0 | 2 | 1 | 1 | 2 |

The [inputs](inputs.txt) through approval matched run 34 byte for byte. Run 35 separated verification into its own requirement. The documents retained ownership, cancellation conflicts, release and history, independent actions during delays and failures, preserved borrowing and authentication, and the three-file limit. Normal workspace and server approvals, including the network implications, took place before execution. Approval came at 10m 36s. Times include operator delays and exclude fixture preparation. Cost uses Deliberator's configured rates for the logged calls. Actual bills, operator time charges and independent test costs are outside the estimate.

## Where time and tokens went

| Stage | Run 34 tokens | Run 35 tokens |
|---|---:|---:|
| Discovery, discussion and documents | 74,981 | 74,925 |
| Planning | 249,799 | 147,559 |
| Execution before FINAL | 1,252,911 | 607,401 |
| FINAL and operator recovery | 420,337 | 1,178,609 |

At the first FINAL call, usage had fallen 47.4% from 1,577,691 to 829,885 tokens. Cost fell from $7.32 to $4.62 and elapsed time from 54m 45s to 28m 23s. FINAL and recovery consumed 58.7% of the assisted run, wiping out the earlier token savings. The total rose 0.5% against run 34 while estimated cost fell 11.5% and time fell 5.8%. Run 32 remains a better autonomous reference.

Astra used 954,559 tokens over 40 calls ($8.793). Luna used 1,053,935 over 53 ($0.137). Execution reviewers accounted for $5.339, managers $1.543 and verifiers $0.118. Across all calls, 50,432 input tokens were cached, 127,363 tokens were output, the peak context was 38,713 and no compactions were reported. See the [handoffs](handoffs.csv) and [reviews](reviews.json). The ledger's ok field describes model calls. Test outcomes are separate.

## Autonomy and recovery

All [128 required fields](fields.json) were present across [17 original observations](originals.json). The [shared behaviour map](BEHAVIOUR.md) was available. An early browser helper could not access its browser instance. Astra diagnosed it and Luna corrected the script automatically. Two other reviewed outcomes needed additional evidence. The run did not reproduce run 34's original data mix-up, so it cannot demonstrate the new recovery for that failure.

FINAL required fresh R-004 followed by R-005. The R-005 script masked temporary login values in errors using a literal `[redacted]` replacement. The controller treats that text anywhere in the script as a reason to exclude it. A read-only reproduction showed the reviewed script matched its stamp and evidence, yet the literal triggered the exclusion. A subsequent verifier printed a replay announcement. Review correctly rejected it because there was no execution record. Later retries also lost the first replay. The controller owned the replay decision, so asking the verifier to rewrite its own script could not restore it.

[Operator inputs](recovery.txt) followed two stops. Interventions did not change app files, saved checks, permissions or acceptance criteria.

1. After call 70 the operator restarted the session with a temporary controller copy. For an explicitly requested fresh restart on the read-only integration task, it allowed component selection despite the prior failure and escalation state, discarded the old repair template and allowed the masking literal only in the inspected script with SHA-256 `04e50997d26d2931b0813b40acdc717a242d88c8bf439e22bb0457ff7cc9317c` and only in the masking expression. Both components ran successfully. Supplemental browser timing failures and a proposed rewrite that changed protected setup blocked the run again.
2. After call 83 the operator kept the temporary replay eligibility change, restored normal template repair and requested method-aware response matching with unchanged setup. Call 93 closed the review. The final execution recorded both components in order, the three primary journeys, four supplemental browser cases and a scope audit. Recovery added 485,636 tokens, $2.15 and 19m 05s including diagnostic time.

A production correction should distinguish an intact reviewed script from one modified by secret removal, report replay eligibility before generation, and route missing controller execution to the controller. The temporary restart exception is unsuitable as a general fix.

## Independent replay

Both clean copies started at Git tree `50c3317582f3c59dc39032e6e4252a3445346a32` with reviewed regressions and matching dependency manifests. The live session used fresh state, a public loopback preview and disposable private accounts and databases. The independent copy recorded original behavior before edits. The [patch](feature.patch.gz) applied cleanly there and stayed byte-identical through assisted completion. Only api/requests.py, ui/api.ts and ui/pages/Mine.tsx changed.

The [standard journeys](replay.txt), [backend](backend-parity.txt), [preservation](preservation.txt), [follow-up](followup.txt), [button state](pending35.txt) and [independent cancellations](independent.txt) matched run 34 byte for byte. Backend, preservation and follow-up also matched the untouched app. These checks cover the agreed scenarios and do not establish exhaustive equivalence.

Decompress with `gzip -dc feature.patch.gz` and follow [run 28's replay instructions](../twenty-eighth/README.md#independent-replay) with thirty-fifth and pending35.txt, plus [all three independent probes](../twenty-ninth/README.md#independent-checks).
