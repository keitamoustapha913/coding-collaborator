# Chapter House • sixteenth live benchmark

[Deliberator f529dcf](https://github.com/keitamoustapha913/coding-collaborator/commit/f529dcfa1f1d9fed0ee19f1cdf99a721d1f845dd) completed six outcomes and fresh FINAL **with one operator intervention after approval**. Independent checks reproduced the previous behavior. Planning improved, but the complete run cost more and took longer than the previous four runs.

| Measure | [12](../twelfth/README.md) | [13](../thirteenth/README.md) | [14](../fourteenth/README.md) | [15](../fifteenth/README.md) | [16](calls.csv) |
|---|---:|---:|---:|---:|---:|
| Tokens including cached input | 1,091,707 | 737,811 | 762,969 | 1,052,482 | 1,168,340 |
| Estimated API equivalent | $5.88 | $3.89 | $4.32 | $6.13 | $8.43 |
| First prompt through last call | 23m 24s | 23m 44s | 24m 02s | 27m 11s | 34m 01s |
| Active calls, overlaps counted once | 19m 53s | 19m 50s | 19m 28s | 23m 46s | 29m 14s |
| First prompt to approval | 7m 24s | 7m 46s | 6m 31s | 9m 58s | 7m 04s |
| Discussion through planning tokens | 166,764 | 165,175 | 117,444 | 257,605 | 166,008 |
| Execution including FINAL | 924,943 | 572,636 | 645,525 | 794,877 | 1,002,332 |
| Execution estimate | $4.35 | $2.40 | $3.21 | $3.66 | $6.89 |
| Priced / attempted calls | 56/56 | 40/40 | 44/44 | 56/56 | 61/61 |
| Peak reported context | 29,244 | 30,852 | 30,730 | 34,767 | 29,400 |
| Reported compactions | 0 | 0 | 0 | 0 | 0 |
| FINAL tokens | 135,601 | 100,442 | 59,011 | 57,200 | 152,107 |
| Stops after approval | 0 | 0 | 0 | 0 | 1 |
| Independent replay | Passed | Passed | Passed | Passed | Passed |

Compared with run 15, run 16 used 115,858 more tokens (+11.0%), cost an estimated $2.30 more (+37.5%) and took 6m 50s longer (+25.1%). Timing includes discussion, approval and recovery delays. Costs are estimates at the configured rates. Preparation, external operator usage and independent replay are excluded. [Handoff flags](handoffs.csv) use one-based [call numbers](calls.csv). A successful model call can produce an invalid verification script.

## Agreement and planning

The first 13 [inputs](inputs.txt) matched run 15 byte for byte. Discovery, specification and blueprint covered four screens. Six outcomes grouped the work previously split across ten. Both regression examples remained assigned. The reviewer requested api/main.py and tsconfig.json and triggered one targeted planning revision. The operator approved verification writes and local server access, which also permits outbound connections. Planning saved 91,597 tokens (35.6%) and 2m 54s compared with run 15. Different task groupings and model responses limit attribution.

## Where the savings went

| Execution role | Calls | Tokens | Estimated cost |
|---|---:|---:|---:|
| Prepare and repair checks | 20 | 426,862 | $2.481 |
| Independent review and diagnosis | 17 | 389,221 | $3.318 |
| Manager | 8 | 128,618 | $1.082 |
| Analysis and edits | 4 | 51,283 | $0.006 |
| Clarification readback | 1 | 6,348 | <$0.001 |

- All six standard baselines recorded observations. Two extra browser readings survived a failed third example. Only R-003.preserve2 needed another request, and it succeeded before editing.
- R-001, R-002, R-003 and FINAL each needed a replacement after a case-format rejection. The four initial Luna calls and associated manager calls used 153,524 tokens before replacement generation. Ten verifier calls went to Astra compared with two in run 15. All 17 reviews went to Astra in both runs. The lower-cost first review path did not activate.
- R-004 produced 55 runner comparisons. Review correctly required additional snapshots around login and the initial reservation. Approval combined both records, but R-006 received only the 349-character follow-up. The 6,999-character earlier record was missing from that handoff. A retry also used out-of-range integers in comparison data, which the runner rejected. The checks needed exact decimal strings.
- R-006 stopped at 921,359 total tokens when a generated script could not import the installed FastAPI package. The operator used one resolution message and confirmation to explain how to load the runner's Python path. No code, credentials, permissions, dependencies or stored evidence were changed by the operator. R-006 alone accounted for 17 calls, 373,043 tokens and $3.02, excluding the clarification readback.
- The plan selected R-004 for automatic FINAL replay. After escalation the executed checks used a new backend case instead. The first executed supplement also failed because nested temporary directories made Chrome's socket path too long. The agent corrected the setup. All seven fresh supplemental cases passed, with 45 runner comparisons. FINAL required separate review.

## Independent validation

Follow the [fixture instructions](../README.md) with fresh history and --with-regressions for the live run. Both original Git trees matched 50c3317582f3c59dc39032e6e4252a3445346a32. Installed dependencies were copied from run 15. The second fixture omitted the regression input and passed the original Atlas journey before patching.

Run python3 -B /absolute/path/to/sixteenth/compare.py from the second fixture root before and after applying the [generated patch](feature.patch) to web. The [backend responses](backend-parity.txt) matched for access checks, normal lending, duplicate requests, repeated approval, empty queue and approved history.

Both copies passed git diff --check and produced identical tracked diffs. The three Chrome journeys, extra.py and linked/parity.py produced [identical results](replay.txt) matching run 15. Checks included interrupted retry, stale actions, separate histories, rebooking, owner-only cancellation and both out-of-range IDs. Only api/requests.py, ui/api.ts and ui/pages/Mine.tsx changed. Results were withheld from the agents.
