# Chapter House • seventeenth live benchmark

[Deliberator 8885517](https://github.com/keitamoustapha913/coding-collaborator/commit/8885517cf3f5d744cbed6341f5e1e0e1efdc0ecf) passed all nine outcomes and fresh FINAL without operator help after approval. Planning needed one operator retry. Independent replay matched run 16. **No overall savings** were observed.

| Measure | [15](../fifteenth/README.md) | [16](../sixteenth/README.md) | [17](calls.csv) |
|---|---:|---:|---:|
| Reported tokens | 1,052,482 | 1,168,340 | ≥1,454,148 |
| Estimated API equivalent | $6.13 | $8.43 | ≥$9.68 |
| First prompt through last call | 27m 11s | 34m 01s | 42m 00s |
| Active calls, overlaps counted once | 23m 46s | 29m 14s | 36m 41s |
| First prompt to approval | 9m 58s | 7m 04s | 11m 13s |
| Discussion through planning tokens | 257,605 | 166,008 | 238,495 |
| Execution including FINAL | 794,877 | 1,002,332 | ≥1,215,653 |
| Execution estimate | $3.66 | $6.89 | ≥$7.39 |
| Priced / attempted calls | 56/56 | 61/61 | 79/81 |
| Peak reported context | 34,767 | 29,400 | 33,611 |
| Reported compactions | 0 | 0 | 0 |
| FINAL tokens | 57,200 | 152,107 | 185,570 |
| Stops after approval | 0 | 1 | 0 |
| Independent replay | Passed | Passed | Passed |

Compared with run 16, reported usage rose by at least 285,808 tokens (24.5%) and an estimated $1.25 (14.9%). Elapsed time rose by 7m 59s (23.5% using unrounded times). Calls 63 and 66 timed out without usage. Their time is included and their usage fields are blank. The 79 priced calls reported 1,340,669 input tokens, zero cached and 113,479 output tokens. Estimates use the application's 2026-12-13 standard rates. Timing includes approval and operator response delays, including about 93 seconds between requesting and confirming the planning retry. Fixture preparation, operator model usage and independent replay are excluded.

## Agreement and autonomy

The [inputs](inputs.txt) match the first 13 of run 16 with a retry and confirmation inserted at lines 10–11. The planner incorrectly combined a read-only inventory audit with other capabilities. After retry, review retrieved three additional sources and requested a targeted revision. The approved plan kept the audit separate, covered four screens, assigned both regression examples and limited edits to three files. Verification received workspace writes and local server access, which also allows outbound connections. Nine outcomes covered the scope grouped into six in run 16. The different breakdown and variation in model responses limit causal attribution.

All nine standard baselines recorded observations. Five additional examples across four outcomes lacked original observations after retry. The saved traceback showed a missing temporary login setting in the check process. This reduces confidence in automated baseline capture. The independent checks below do not change that result.

## Where the time and tokens went

| Execution role | Attempts | Known tokens | Estimated USD |
|---|---:|---:|---:|
| Verification | 34 | ≥588,244 | ≥2.755 |
| Review and diagnosis | 23 | 481,070 | 4.125 |
| Manager | 4 | 57,721 | 0.496 |
| Analysis and edits | 6 | 88,618 | 0.010 |

- Planning added 72,487 tokens over run 16. Execution added at least 213,321. Verification and review together used 73.5% of all reported tokens. Every review went to Astra.
- The [handoffs](handoffs.csv) reference one-based [call numbers](calls.csv). Luna handled 22 verifier calls. Four focused corrections (47, 48, 59, 77) all went on to Astra (49, 51, 61, 78). The first preflight repair (28) avoided immediate escalation. The FINAL preflight repair (74) needed Astra (75). No case-format repair call was recorded. R-005 and R-006 approvals retained references to earlier evidence.
- Compilation caught a missing UI import. The agents fixed it. Generated checks also used a wrong button selector, omitted a router, confused numeric and boolean availability, and reversed IDs. The manager recovered both verifier timeouts. FINAL included conflicting reservations in its test data and a proposed repair lacked a unique edit location. The manager retried and independent review passed.
- The next candidates for improvement are to check disposable login settings before running groups of examples, validate inventory assignments before plan review, and give Luna exact editable sections for small repairs. Keep independent review and fresh FINAL.

## Independent reproduction

Follow the [fixture instructions](../README.md) with fresh history and --with-regressions for the live run. A second fixture omitted the regression input. Both started at tree 50c3317582f3c59dc39032e6e4252a3445346a32 with installed dependencies copied from run 16. The original Atlas journey passed before patching.

From the second fixture root with Node 24, set d to the absolute path of this benchmark directory. Run these checks before and after applying the [generated patch](feature.patch) with git -C web apply "$d/feature.patch".

```bash
python3 -B "$d/../sixteenth/compare.py"
python3 -B "$d/preserve.py"
```

[Backend responses](backend-parity.txt) matched. All five [additional scenarios](preservation.txt) passed on both versions with separate databases. They cover history order and isolation, unknown books, duplicate requests before and after approval, queue order and removal, and an approved reservation blocking another member. The original and patched checks were run outside Deliberator.

Both patched copies passed git diff --check and had identical tracked changes. The three Chrome journeys, extra.py and linked/parity.py produced [identical results](replay.txt) matching run 16. These cover cancellation, reload, sign-out, interrupted retry, stale actions, ownership, rebooking and both out-of-range IDs.
