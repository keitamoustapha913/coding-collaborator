# Chapter House • eighteenth live benchmark

[Deliberator 6dae86a](https://github.com/keitamoustapha913/coding-collaborator/commit/6dae86a4047dbd82cf1121166f518c13d6b8d6a5) completed nine requirements and fresh FINAL in **20m 01s**. Only the scheduled discussion, permissions and approval were needed. All 43 calls reported usage. The independent replays matched run 17.

| Measure | [15](../fifteenth/README.md) | [16](../sixteenth/README.md) | [17](../seventeenth/README.md) | [18](calls.csv) |
|---|---:|---:|---:|---:|
| Reported tokens | 1,052,482 | 1,168,340 | ≥1,454,148 | 748,569 |
| Estimated API equivalent | $6.13 | $8.43 | ≥$9.68 | $4.33 |
| First prompt through last call | 27m 11s | 34m 01s | 42m 00s | 20m 01s |
| Active calls, overlaps counted once | 23m 46s | 29m 14s | 36m 41s | 17m 03s |
| First prompt to approval | 9m 58s | 7m 04s | 11m 13s | 7m 31s |
| Discussion through planning tokens | 257,605 | 166,008 | 238,495 | 169,393 |
| Execution including FINAL | 794,877 | 1,002,332 | ≥1,215,653 | 579,176 |
| Execution estimate | $3.66 | $6.89 | ≥$7.39 | $2.73 |
| Priced / attempted calls | 56/56 | 61/61 | 79/81 | 43/43 |
| Peak reported context | 34,767 | 29,400 | 33,611 | 28,734 |
| Reported compactions | 0 | 0 | 0 | 0 |
| FINAL tokens | 57,200 | 152,107 | 185,570 | 45,847 |
| Stops after approval | 0 | 1 | 0 | 0 |
| Independent replay | Passed | Passed | Passed | Passed |

Compared with run 17, usage fell by at least 705,579 tokens (48.5%) and estimated cost fell by at least $5.35 (55.3%). Wall time fell by 21m 59s (52.3%). Run 17 had two unpriced timeouts. Against fully priced run 16, reductions were 35.9%, 48.6% and 41.2% respectively. [Run 13](../thirteenth/README.md) still used fewer tokens and cost less at 737,811 and $3.89. It took 23m 44s.

Run 18 reported 703,166 input tokens, zero cached and 45,403 output tokens. Prices use the application's 2026-12-13 standard rates, excluding operator model usage, preparation and independent replay. Timing includes response delays. Comparisons use unrounded ledger values.

## Shared understanding and autonomy

The [13 inputs](inputs.txt) match run 17 with its planning retry and confirmation removed. Discovery and both documents covered four screens. The nine requirements kept owner-only cancellation, history after reload, release and rebooking, queue refresh, the API contract, normal approval, authentication, the file boundary and the agreed browser checks. Both regression examples remained assigned. The reviewer requested api/main.py and tsconfig.json and triggered a targeted revision for six assignments. The inventory audit needed no grants. The operator approved workspace writes and local server access, which also allows outbound connections. No operator input followed plan approval.

All nine standard baselines recorded results. The four additional observations selected in this plan all succeeded. Run 17 selected nine and missed five. Independent replay used the same five preservation scenarios across both runs. The difference in generated examples, model variability and run 17 timeouts limit attribution to a specific code change.

## Execution

| Role | Calls | Tokens | Estimated USD |
|---|---:|---:|---:|
| Verification including baselines | 14 | 231,141 | 0.207 |
| Review | 14 | 295,445 | 2.517 |
| Analysis and edits | 4 | 52,590 | 0.006 |
| Manager interventions | 0 | 0 | 0 |

- Luna handled 13 of 14 verifier calls. [Handoffs](handoffs.csv) use one-based [call numbers](calls.csv). On R-001, the review requested a check that cancelling Atlas left Birch actionable. Luna's focused repair (21) needed Astra (22). On R-002, Luna corrected the displayed history order check (40) without another verifier. Astra independently reviewed both results.
- R-005 added backend snapshots for duplicate requests and repeated approval. R-001 and R-005 retained earlier observations with their follow-ups. All 14 execution reviews used Astra. No priorSourceReview handoff was recorded. The saved supplemental scripts did not use the optional local_server helper. This run cannot establish the savings of those two features individually.
- FINAL took one verifier and one reviewer call. Three commands and six supplemental cases passed, covering interrupted retry, stale actions, refresh failure, session boundaries, independent requests and normal borrowing.

## Independent validation

Use the [fixture instructions](../README.md) with fresh history and --with-regressions for the live run. Both starting trees matched 50c3317582f3c59dc39032e6e4252a3445346a32. Installed dependencies came from run 17. The other fixture omitted regression input and passed the original Atlas journey.

From the second fixture root, set d to the absolute path of this directory. Run the following before and after applying the [generated patch](feature.patch) with git -C web apply "$d/feature.patch".

```bash
python3 -B "$d/../sixteenth/compare.py"
python3 -B "$d/../seventeenth/preserve.py"
```

[Backend responses](backend-parity.txt) and [five preservation scenarios](preservation.txt) matched before and after. Both patched copies had identical tracked diffs, passed git diff --check and produced identical results on these checks and the [three Chrome journeys, extra.py and linked/parity.py](replay.txt). Independent results were withheld from Deliberator.
