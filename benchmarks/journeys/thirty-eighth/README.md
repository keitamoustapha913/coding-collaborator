# Chapter House • run 38

**Completed with one intervention.** [Deliberator 786b557](https://github.com/keitamoustapha913/coding-collaborator/commit/786b557) ran live Luna and Astra agents from discovery through fresh FINAL review. The clean attempt stopped at 6/7 after 37m 24s. One [operator instruction and its confirmation](recovery.txt) resolved a verification blocker. The application diff stayed identical through completion. No controller changes, restarts or manual edits were needed.

## Comparison

| Measure | [32](../thirty-second/README.md) | [35](../thirty-fifth/README.md) | [36](../thirty-sixth/README.md) | [37](../thirty-seventh/README.md) | [38](calls.csv) |
|---|---:|---:|---:|---:|---:|
| Recorded tokens | 1,304,649 | 2,008,494 | 1,764,488 | ≥1,912,517 | ≥1,237,899 |
| Estimated API equivalent, rounded | $6.06 | $8.93 | $7.37 | ≥$8.82 | ≥$5.85 |
| First prompt through last model response | 47m 35s | 63m 35s | 53m 21s | 64m 14s | 48m 01s |
| Active calls, overlaps counted once | 40m 02s | 49m 41s | 43m 37s | 51m 16s | 37m 42s |
| Priced calls / calls | 72/72 | 93/93 | 88/88 | 96/97 | 67/68 |
| Approved requirements plus fresh FINAL | 7 + 1 | 8 + 1 | 7 + 1 | 8 + 1 | 7 + 1 |
| Stops after approval | 0 | 2 | 3 | 0 | 1 |

Elapsed time fell 25.2% versus run 37, about 16m 13s. Active time fell 26.4%. Elapsed includes operator and polling delays, including about 89 seconds between the blueprint response and planning request. Fixture setup and the separate audit are outside the model ledger. Run 32 remains a slightly faster autonomous reference.

**Usage is incomplete.** Call 48 in start order, the R-007 Astra manager, timed out after 122.61s. Run 37 lacked usage for a planning review. Both durations count. The blank usage fields in [calls.csv](calls.csv) are unknown. Recorded totals fell 674,618 tokens (35.3%) and $2.975476 (33.7%). Exact overall savings are unknown. Estimates use Deliberator’s configured API rates and exclude operator costs.

For a fully metered comparison, take every call from the first baseline onward, including recovery, and exclude all manager calls in both runs. This subset fell from 1,593,884 to 952,163 tokens (40.3%) and from $6.3564 to $3.8178 (39.9%). It excludes the cost of managing failures.

| Stage | Run 37 tokens | Run 38 tokens |
|---|---:|---:|
| Discovery, discussion and documents | 76,443 | 74,541 |
| Planning | ≥150,311 | 197,354 |
| Execution before first FINAL model call | 1,369,000 | ≥822,158 |
| FINAL through completion | 316,763 | 143,846 |

FINAL used 54.6% fewer tokens. Execution reviewers used 438,023 tokens and $3.742 versus $6.075 in run 37. Verifiers used 413,945 and $0.065. Across all stages Astra recorded 600,042 tokens and $5.7553 across 26 priced calls plus one missing call. Luna used 637,857 tokens and $0.0907 across 41 calls. Reported peak context was 36,067 with 7,680 cached tokens, 98,796 output tokens and no reported compactions.

## Shared understanding and autonomy

The [15 inputs through approval](inputs.txt) matched run 37 byte for byte. Approval came at 11m 53s, including workspace writes and local server access with outbound network disclosure. The documents grouped history with cancellation. They retained per-book independence, owner-only pending updates, 409 conflicts, release and queue refresh, existing borrowing and sign-in flows, and the same three-file boundary. The plan covered both orders of stale approval and cancellation before edits.

1. The first R-003 backend check timed out. A replacement used an unsupported Python helper. The agents corrected both and independently reviewed the result. Browser setup mistakes were also repaired automatically.
2. R-007 needed proof that the backend scenarios actually used separate disposable storage. Initialization alone was insufficient. A safeguard rejected a change to the working subprocess setup and the manager timed out during recovery. At the stop the session had recorded 987,938 tokens and $4.500848 across 55 priced calls out of 56.
3. The operator instructed Deliberator to keep the runner intact and make a real request inside the isolated backend child, checking storage and cleanup. R-007 passed review. From the stop through completion, 12 calls used 249,961 tokens and $1.345108.
4. FINAL replayed R-003 afresh. A supplemental check read an outdated catalogue. The agents added a reload, waited for the matching book and checked the visible action or reserved state. The final reviewer accepted three original runner commands, the backend replay and nine isolated supplemental cases.

No requirement reopened. The broader recovery path and the new review optimization for appended cases were not demonstrated here. The [handoffs](handoffs.csv) show no priorSourceReview packet. Procedure choices differed between runs, so one comparison cannot attribute savings to specific changes.

## Independent verification

Both clean fixtures started at tree `50c3317582f3c59dc39032e6e4252a3445346a32` with reviewed regressions and identical dependency manifests. Only installed dependencies were reused. Fresh state, a public loopback preview, private disposable accounts and temporary SQLite were used. All [93 requested fields](fields.json) were present across [13 original observations](originals.json), compared with 105 across 15 for run 37. See the [behaviour map](BEHAVIOUR.md) and [reviews](reviews.json).

The [patch](feature.patch.gz) changed only api/requests.py, ui/api.ts and ui/pages/Mine.tsx. It applied cleanly to the second fixture and matched the live diff. The [standard](replay.txt), [backend](backend-parity.txt), [preservation](preservation.txt), [follow-up](followup.txt), [busy button](pending38.txt) and [concurrent cancellation](independent.txt) reports matched run 37 byte for byte. Backend, preservation and follow-up also matched the original application. These results establish parity on the tested scenarios only.

Decompress with `gzip -dc feature.patch.gz`. Follow [run 28’s replay instructions](../twenty-eighth/README.md#independent-replay) with thirty-eighth and pending38.txt and include [all three independent probes](../twenty-ninth/README.md#independent-checks).
