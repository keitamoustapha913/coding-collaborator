# Chapter House • run 37

**Autonomous completion returned in this run.** [Deliberator ee27541](https://github.com/keitamoustapha913/coding-collaborator/commit/ee27541) ran live Astra and Luna agents from discovery through independent review of fresh FINAL evidence. After normal plan and access approvals, it needed zero operator corrections, restarts or controller changes. One success does not establish reliability across runs.

## Comparison

| Measure | [32](../thirty-second/README.md) | [33](../thirty-third/README.md) | [34](../thirty-fourth/README.md) | [35](../thirty-fifth/README.md) | [36](../thirty-sixth/README.md) | [37](calls.csv) |
|---|---:|---:|---:|---:|---:|---:|
| Tokens | 1,304,649 | 2,232,301 | 1,998,028 | 2,008,494 | 1,764,488 | ≥1,912,517 |
| Estimated API equivalent | $6.06 | $11.21 | $10.09 | $8.93 | $7.37 | ≥$8.821 |
| First prompt through last response | 47m 35s | 70m 58s | 67m 31s | 63m 35s | 53m 21s | 64m 14s |
| Active calls, overlaps counted once | 40m 02s | 62m 18s | 57m 52s | 49m 41s | 43m 37s | 51m 16s |
| Priced calls / calls | 72/72 | 102/102 | 98/98 | 93/93 | 88/88 | 96/97 |
| Approved requirements plus fresh FINAL | 7 + 1 | 7 + 1 | 7 + 1 | 8 + 1 | 7 + 1 | 8 + 1 |
| Stops after approval | 0 | 2 | 1 | 2 | 3 | 0 |

**Measurement gap.** Call 14, an Astra planning review, timed out after 240 seconds without reporting tokens or price. Its duration is included. The [ledger](calls.csv) leaves unknowns empty. The retry succeeded. A separate Luna verification timeout for R-002 and R-003 reported 31,013 tokens, included here. Prices use Deliberator’s configured rates and exclude operator costs, fixture setup and independent auditing. Times include any operator delays.

Against assisted run 36, recorded usage increased by at least 148,029 tokens (8.4%) and $1.455 (19.8%). Elapsed time rose by 10m 52s (20.4%) using unrounded timestamps. Run 32 remains the fastest autonomous reference here. The missing call prevents exact overall comparisons.

Execution after approval was fully metered. Including recovery, it rose from 1,545,747 tokens and $5.746 to 1,685,763 and $7.128 (+9.1% and +24.0%). The first execution call through the last response took 50m 50s versus 43m 37s. FINAL model calls through completion used 59.8% fewer tokens, but the earlier work outweighed that reduction.

## Shared understanding and execution

[Inputs through approval](inputs.txt) matched run 36 byte for byte. The live session used a clean database, local preview, disposable accounts and the same approvals for workspace writes and starting a server with network access. The documents separated persistent history from the other cancellation work. The eight requirements retained owner-only pending cancellation, conflict handling, book release, queue refresh, independent buttons under delay and failure, login, normal lending and the three-file scope. Plan approval came at 13m 18s versus 9m 39s.

| Stage | Run 36 tokens | Run 37 tokens |
|---|---:|---:|
| Discovery, discussion and documents | 74,780 | 76,443 |
| Planning | 143,961 | ≥150,311 |
| Execution before first FINAL model call | 758,397 | 1,369,000 |
| First FINAL model call through completion | 787,350 | 316,763 |

The controller already attempted replay before the first FINAL model call. All eight outcomes had passed by call 71. R-005’s approval included supporting evidence, which the standalone replay guard excludes. The controller reopened seven linked outcomes and retained R-004. Calls 72–84 added 294,345 tokens and $2.05 before FINAL could proceed. The split above follows the ledger and counts that work in execution.

A shared verifier timeout recovered with separate checks. During FINAL, the manager redirected a stalled setup repair. The verifier then fixed a signed-out refresh. The reviewer required a live stale cancellation after Liv approved Atlas. On rerun the browser recorded a 409, an alert on Atlas, no false success and an approved record without Cancel after reopening. The controller also freshly ran R-005 for overlapping actions.

Astra accounted for 944,788 known tokens and $8.695 across 40 priced calls plus one unmetered call. Luna used 967,729 and $0.126 over 56 calls. Execution reviewers alone used 722,869 tokens and $6.075, versus 750,761 and $0.102 for verifiers. Reported peak context was 35,747 with 26,880 cached tokens, 115,066 output tokens and no reported compactions.

The main opportunity is to identify approvals that rely on extra evidence before FINAL and schedule a complete replay for the affected requirement. Keep fresh final checks and invalidate other approvals when their inputs actually change.

## Independent verification

Both fixtures started at tree `50c3317582f3c59dc39032e6e4252a3445346a32` with reviewed regressions and matching dependency manifests. Only installed dependencies were reused. All [105 required fields](fields.json) were present across [15 original observations](originals.json). See the [behaviour map](BEHAVIOUR.md), [handoffs](handoffs.csv) and [reviews](reviews.json). The ledger’s ok flag records whether a model call succeeded, independent of check results.

The [patch](feature.patch.gz) applied to a second clean fixture and matched the completed live diff. Only api/requests.py, ui/api.ts and ui/pages/Mine.tsx changed. The [standard](replay.txt), [backend](backend-parity.txt), [preservation](preservation.txt), [follow-up](followup.txt), [busy button](pending37.txt) and [concurrent cancellation](independent.txt) reports matched run 36 byte for byte. Backend, preservation and follow-up also matched the original application. These results establish parity on the tested scenarios only.

Decompress with `gzip -dc feature.patch.gz`. Follow [run 28’s replay instructions](../twenty-eighth/README.md#independent-replay) with thirty-seventh and pending37.txt and include [all three independent probes](../twenty-ninth/README.md#independent-checks).
