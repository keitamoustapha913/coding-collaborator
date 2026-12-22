# Chapter House • run 40

**Autonomous completion in 49m 02s. All six independent reports matched the passing reference.** Live Luna and Astra agents used [Deliberator 6bc5bf6](https://github.com/keitamoustapha913/coding-collaborator/commit/6bc5bf6) from discovery to fresh FINAL review. Compared with run 39, elapsed time fell 11m 24s (18.9%), token use rose 69,130 (5.3%) and estimated API cost rose $0.842 (13.8%).

## Comparison

| Measure | [32](../thirty-second/README.md) | [36](../thirty-sixth/README.md) | [37](../thirty-seventh/README.md) | [38](../thirty-eighth/README.md) | [39](../thirty-ninth/README.md) | [40](calls.csv) |
|---|---:|---:|---:|---:|---:|---:|
| Recorded tokens | 1,304,649 | 1,764,488 | ≥1,912,517 | ≥1,237,899 | 1,305,523 | 1,374,653 |
| Estimated API equivalent | $6.06 | $7.37 | ≥$8.82 | ≥$5.85 | $6.103 | $6.945 |
| First prompt through last response | 47m 35s | 53m 21s | 64m 14s | 48m 01s | 60m 26s | 49m 02s |
| Active calls, overlaps counted once | 40m 02s | 43m 37s | 51m 16s | 37m 42s | 54m 16s | 42m 24s |
| Priced calls / calls | 72/72 | 88/88 | 96/97 | 67/68 | 69/69 | 68/68 |
| Stops after approval | 0 | 3 | 0 | 1 | 0 | 0 |

Elapsed time includes replies during planning. Fixture setup and independent auditing are excluded. The [ledger](calls.csv) uses Deliberator’s configured prices. Estimates exclude any separate cost of the operator. Runs 37 and 38 lack one usage record each. Run 40 finished 61 seconds after run 38’s assisted time and 87 seconds after run 32. The missing usage prevents an exact cost or token comparison with run 38.

## Where the difference came from

| Stage | Run 39 tokens | Run 40 tokens | Change | Run 40 estimated cost |
|---|---:|---:|---:|---:|
| Discovery, discussion and documents | 75,378 | 74,621 | −757 | $0.583 |
| Planning through approval | 236,936 | 323,696 | +86,760 | $2.155 |
| Original observations through implementation and review | 898,944 | 869,371 | −29,573 | $3.650 |
| FINAL | 94,265 | 106,965 | +12,700 | $0.557 |

Discovery through document generation covers the first eight calls in both runs. Planning ends at the first task-specific call. Execution including FINAL used 1.7% fewer tokens. Extra planning alone exceeded the total token increase. The planner revisited R-002, R-007 and the journey twice, followed by corrections to FINAL and the browser plan. Approval came at 13m 07s.

- **Verification ran faster.** Across all tasks, verifier calls fell from 26 to 23, tokens from 479,906 to 432,873 and summed call time from 42m 28s to 27m 28s. These durations overlap. R-001 verifier calls fell from 16 to 2, using 35,605 tokens versus 308,635. No [handoff](handoffs.csv) requested a case-format repair. The assignments changed between runs, so the R-001 comparison alone cannot establish the effect of scenario slots.
- **Review cost more.** Execution reviewers used 424,383 tokens in 16 calls versus 328,793 in 13. Estimated reviewer cost rose $0.870, from $2.911 to $3.781. Reviews required proof that cancelled rows had no actions, failed database writes left records untouched, and queue and history checks observed the intended requests.
- **Recovery stayed automatic.** The manager intervened internally twice. R-003 had missing or invalid links from checks to evidence. R-007 lacked detectable build and startup calls, and a repair changed protected setup. Luna produced a replacement. No operator repair, restart, permission change or controller edit occurred after approval.
- **Usage by model.** Astra used 710,184 tokens in 29 calls ($6.849184). Luna used 664,469 in 39 ($0.095791). Total usage includes 3,840 cached input tokens and 110,715 output tokens. Peak reported context was 41,322 with zero reported compactions.

## Verification and comparability

Both new workspaces began at tree `50c3317582f3c59dc39032e6e4252a3445346a32`. Only installed dependencies were reused after comparing manifests. The live session used fresh state, local preview, disposable test accounts and the same [15 inputs](inputs.txt) as run 39. The [project checks](../regressions.json) grew from two to four. The two behaviors missed in run 39 were explicitly disclosed during planning this time. The external test scripts were unchanged. This measures a stronger plan and cannot isolate the effect of any single controller change.

All 91 [required fields](fields.json) across 16 [original observations](originals.json) were present. The [shared behavior map](BEHAVIOUR.md) guided checks. Seven requirements and FINAL had approved evidence records. Fresh FINAL executed the three original runner commands and eleven supplemental scenarios, including all four linked project checks. See [review findings](reviews.json).

The [generated patch](feature.patch.gz) changed only api/requests.py, ui/api.ts and ui/pages/Mine.tsx. It applied unchanged to a separate clean fixture. The six outputs below matched run 38 byte for byte. Run 39 matched four.

| Independent report | Result |
|---|---|
| [Browser journeys and backend cases](replay.txt) | Passed, including a visible alert after stale cancellation returned 409 |
| [Independent actions](independent.txt) | Passed all three timings, including immediate recovery while still pending |
| [Pending controls](pending40.txt) | Other request stayed enabled during and after cancellation |
| [Backend parity](backend-parity.txt) | Matched the original fixture |
| [Preserved UI](preservation.txt) | Matched the original fixture |
| [Follow-up flows](followup.txt) | Matched the original fixture |

To reproduce the audit, use the [replay procedure](../twenty-eighth/README.md#independent-replay) with the fortieth patch and pending40.txt. Include all three modes of [independent.mjs](../twenty-ninth/independent.mjs) using the extra.py harness. The next efficiency targets are repeated planning revisions and the cost of reviewing corrected checks. Retain the recovery scenarios and fresh final journey.
