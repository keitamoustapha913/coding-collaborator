# Chapter House • nineteenth live benchmark

[Deliberator d418678](https://github.com/keitamoustapha913/coding-collaborator/commit/d41867815dda87b47a047ae0cae664eaaf9f2781) completed all six requirements and fresh FINAL without operator help after approval. Two recovery prompts were needed before approval. **Review got cheaper, but overall usage, estimated cost and elapsed time increased.**

| Measure | [16](../sixteenth/README.md) | [17](../seventeenth/README.md) | [18](../eighteenth/README.md) | [19](calls.csv) |
|---|---:|---:|---:|---:|
| Reported tokens | 1,168,340 | ≥1,454,148 | 748,569 | ≥928,370 |
| Estimated API equivalent | $8.43 | ≥$9.68 | $4.33 | ≥$6.02 |
| First prompt through last call | 34m 01s | 42m 00s | 20m 01s | 33m 49s |
| Active calls, overlaps counted once | 29m 14s | 36m 41s | 17m 03s | 29m 46s |
| First prompt to approval | 7m 04s | 11m 13s | 7m 31s | 14m 28s |
| Discussion through planning tokens | 166,008 | 238,495 | 169,393 | ≥340,536 |
| Execution including FINAL | 1,002,332 | ≥1,215,653 | 579,176 | 587,834 |
| Execution estimate | $6.89 | ≥$7.39 | $2.73 | $2.80 |
| Priced / attempted calls | 61/61 | 79/81 | 43/43 | 49/50 |
| Peak reported context | 29,400 | 33,611 | 28,734 | 30,390 |
| Reported compactions | 0 | 0 | 0 | 0 |
| FINAL tokens | 152,107 | 185,570 | 45,847 | 120,429 |
| Stops after approval | 1 | 0 | 0 | 0 |
| Independent replay | Passed | Passed | Passed | Passed |

Compared with run 18, reported usage rose by 179,801 tokens (24.0%), estimated cost by $1.69 (39.1%) and elapsed time by 13m 48s (68.9%). The ledger reports 864,819 input tokens including 11,776 cached, and 63,551 output tokens. Percentages use unrounded ledger values. Wall time includes operator response delays.

| Stage | 18 calls | 19 calls | 18 tokens | 19 tokens | 18 USD | 19 USD |
|---|---:|---:|---:|---:|---:|---:|
| Discussion through planning | 11 | 19 | 169,393 | ≥340,536 | 1.599 | ≥3.221 |
| Analysis and edits | 4 | 4 | 52,590 | 60,122 | 0.006 | 0.007 |
| Verification including baselines | 14 | 16 | 231,141 | 288,307 | 0.207 | 0.864 |
| Execution review | 14 | 9 | 295,445 | 205,600 | 2.517 | 1.646 |
| Manager | 0 | 2 | 0 | 33,805 | 0 | 0.284 |

Planning accounts for 171,143 of the 179,801 additional reported tokens. Execution review used 30.4% fewer tokens and cost 34.6% less. Only one review used Luna. Fewer requirements and review calls, different examples and model variability mean the savings cannot be attributed to routing alone. Execution including FINAL used 1.5% more tokens and cost 2.6% more.

## What changed during the run

The [input log](inputs.txt) preserves run 18’s answers and adds a specification retry and a confirmed planning retry. The first specification call timed out after 136.6 seconds with no usage event. Elapsed and active time include the attempt. Its unknown usage makes reported tokens and cost lower bounds. Estimates use Deliberator’s standard 2026-12-13 rates and exclude the operator, dependency setup and independent replay.

The four screens and requested behaviors were grouped into six requirements instead of nine. The first plan failed validation of an original-behavior check for the backend. The retry reused the inventory and retained both regression examples. Approval covered workspace writes and a local server, which also allows outbound connections. Six baselines and eight additional examples recorded observations, including one targeted retry. Run 18 had four additional observations.

| Run 19 | Acceptance scope | Run 18 |
|---|---|---|
| R-001 | Owner’s pending Cancel action, no action after approval or cancellation, interrupted retry | R-001 |
| R-002 | Persistent history, release and rebooking, queue refresh | R-002 to R-004 |
| R-003 | Owner-only POST, unchanged rows on conflict, SQLite integer limits | R-005 |
| R-004 | Borrowing, approval, sign-in and sign-out | R-006 and R-007 |
| R-005 | Only the three approved files, unchanged runner, schema and dependencies | R-008 |
| R-006 | Atlas and Birch cancellation, ordinary Atlas and backend verification | R-009 |

The [handoff flags](handoffs.csv) refer to one-based [call numbers](calls.csv). Luna corrected a backend check before execution (30). Astra requested a direct comparison of stored rows before and after cancelling an already approved request (31). Luna repaired the check (32) and Astra accepted it (33). Luna completed the inventory review (34) using 14,934 tokens and an estimated $0.0016. Run 18 sent every execution review to Astra.

## Recovery and final verification

R-006 needed the original failed-sign-in result for R-004. The database had recorded the 401, alert and visible form in R-004.preserve1. The [handoff](../../../src/delivery/baseline.ts#L590) includes original examples for the preferred task or FINAL. The manager directed a reconstruction and Astra verified the comparison. Calls 41–44 cost 98,686 tokens including the manager and second review.

FINAL needed six calls across verification, management and review. Luna and Astra both attempted preflight repair. Deliberator rejected the edit count, the manager redirected the verifier and Astra regenerated the check. Fresh Atlas, Atlas Cancel and Birch Cancel passed alongside 57 comparisons across Normal, Retry, Stale and Backend. FINAL cost $0.926 versus $0.209 in run 18. These totals overlap the role table.

The next candidates are to validate original checks before requesting another complete plan, supply cited baseline examples to dependent checks, and retain the original preparation error when an edit fails validation. Keep fresh FINAL and the independent review.

## Independent replay

Both clean [fixtures](../README.md) started at tree 50c3317582f3c59dc39032e6e4252a3445346a32 with installed dependencies copied from run 18. Only the live fixture received --with-regressions. A second fixture passed the original Atlas journey before applying the [generated patch](feature.patch). Both patched copies had identical tracked changes, passed git diff --check and matched run 18 on [Chrome and additional checks](replay.txt), [backend responses](backend-parity.txt) and [five preservation scenarios](preservation.txt). No independent results went to the agents.

Follow [run 18’s replay steps](../eighteenth/README.md#independent-validation) with d pointing to this directory. For an extra observation outside the scored checks, run the following in the generated fixture root after applying either version's patch, with d still pointing to this directory.

```bash
cp "$d/pending.mjs" .
sed 's/extra.mjs/pending.mjs/' extra.py > pending.py
python3 -B pending.py
```

With two pending books, holding Atlas cancellation disabled Birch’s Cancel button until Atlas finished in [18](pending18.txt) and [19](pending19.txt). Both restored the action afterwards. The original criteria specify the held request’s button state and leave simultaneous cancellations unspecified.

## Follow-up repair experiment

After the benchmark, a separate paired test compared the original implementation at d418678 with the revised preflight logic. The test removed the last closing parenthesis from an in-memory copy of the saved 278-line FINAL Python supplement. Both versions ran their syntax checks and asked Luna at medium effort to repair the copy. Neither executed the application journey or changed the archived results.

| One repair | Original | Revised |
|---|---:|---:|
| Reported line in the Backend case | 271 | 278 |
| Request data in bytes | 23,306 | 1,501 |
| Total tokens | 11,828 | 5,587 |
| Cached input tokens | 3,840 | 0 |
| Estimated API equivalent | $0.0008664 | $0.0005867 |
| Model call time | 5.586 s | 4.651 s |
| Exact original script restored | Yes | Yes |

The isolated parser sees shared setup plus one case. Its line 271 corresponds to line 278 in the full draft. Translating that location lets Luna receive just the surrounding lines. This deliberately introduced syntax error differs from the original run’s failed repair. Cache usage differed, and one pair cannot establish typical speed or end-to-end savings.

A separate read-only replay of the R-006 handoff recovered R-004.preserve1 from stored prerequisite evidence, including the original 401 response, alert and visible form. No fresh verdict was inferred from the earlier observation.
