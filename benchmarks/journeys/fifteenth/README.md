# Chapter House • fifteenth live benchmark

[Deliberator 36d9d59](https://github.com/keitamoustapha913/coding-collaborator/commit/36d9d5944f8864c4d5e2a3b9088dfe80168def92) completed ten outcomes and fresh FINAL without help after approval. Independent checks reproduced the previous behavior. **Total cost, tokens and time increased compared with runs thirteen and fourteen.**

| Measure | [Run 12](../twelfth/README.md) | [Run 13](../thirteenth/README.md) | [Run 14](../fourteenth/README.md) | [Run 15](calls.csv) |
|---|---:|---:|---:|---:|
| Tokens including cached input | 1,091,707 | 737,811 | 762,969 | 1,052,482 |
| Estimated API equivalent | $5.88 | $3.89 | $4.32 | $6.13 |
| First prompt through last call | 23m 24s | 23m 44s | 24m 02s | 27m 11s |
| Active calls, overlaps counted once | 19m 53s | 19m 50s | 19m 28s | 23m 46s |
| First prompt to approval | 7m 24s | 7m 46s | 6m 31s | 9m 58s |
| Priced / attempted calls | 56/56 | 40/40 | 44/44 | 56/56 |
| Peak reported context | 29,244 | 30,852 | 30,730 | 34,767 |
| Reported compactions | 0 | 0 | 0 | 0 |
| Discussion through planning tokens | 166,764 | 165,175 | 117,444 | 257,605 |
| Execution including FINAL | 924,943 | 572,636 | 645,525 | 794,877 |
| Execution estimate | $4.35 | $2.40 | $3.21 | $3.66 |
| Execution verifier / reviewer calls | 21 / 20 | 11 / 12 | 14 / 16 | 20 / 17 |
| FINAL attempts | 3 | 2 | 1 | 1 |
| FINAL tokens | 135,601 | 100,442 | 59,011 | 57,200 |
| Extra planning interventions / stops after approval | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Independent replay | Passed | Passed | Passed | Passed |

Compared with run fourteen, the increase was 289,513 tokens (37.9%), $1.81 (42.0%) and 3m 09s (13.1%). Against run thirteen it was 314,671 tokens (42.6%), $2.24 (57.5%) and 3m 27s (14.5%). Differences use unrounded totals. The [handoff flags](handoffs.csv) reference one-based [call rows](calls.csv).

## Where the extra work went

The [thirteen inputs](inputs.txt) matched run fourteen byte for byte. The documents retained four screens and the same scope. The model separated invalid cancellations from successful ones and account access from ordinary borrowing. That produced ten outcomes rather than eight. Both required regressions stayed in scope.

The reviewer retrieved api/main.py and requested revisions to the backend assignments and verification journey, then a separate change to shared decisions. The controller also rejected final-only checkpoints on individual requirements. All three corrections were automatic. The operator approved workspace writes and local server access, which also allows outbound connections. No other interventions occurred.

Planning used 140,161 more tokens and cost about $1.37 more than run fourteen. Approval came 207 seconds later. Execution used 149,352 more tokens but took approximately 17m 13s after approval, 18 seconds less than run fourteen. Only two product editing calls were needed, consuming 23,390 tokens. Verification and review together used 731,974 execution tokens.

## What the three improvements measured

- Both original backend scripts used the provided ASGI helper. The backend outcomes passed on their first post-edit reviews. No backend timeout or manager call occurred. All ten standard baseline entries recorded observations.
- The planner already included the ordinary Atlas journey in each browser suite. No missing command needed automatic insertion. Logs recorded 15 post-edit command reuses. A separate shared check for seven extra original examples across six tasks failed with a generic error. Ordinary approval evidence was later reconstructed from original sources for R-007. The failed batch cannot establish that all seven details were captured before editing.
- FINAL included seven checkpoints and eight linked backend examples. The plan did not select reusable script components. Script replay savings remain unmeasured. FINAL passed on its first attempt. Generation took 143 seconds compared with 179 seconds previously.

R-002 needed two corrections because scenarios shared database state and then expected an empty queue with an unrelated pending request. R-010 needed repairs for incompatible JavaScript module syntax and an outdated catalogue view. The complete verification task consumed 157,589 tokens before the independent FINAL check. These issues point to smaller retries for failed original checks and explicit fresh state and refresh instructions for each browser scenario.

## Independent validation

Follow the [fixture instructions](../README.md) with fresh history, the public loopback preview and --with-regressions. Both original Git trees matched 50c3317582f3c59dc39032e6e4252a3445346a32. Installed dependencies were copied from run fourteen. The ordinary Atlas journey passed before the first prompt.

Apply the [generated patch](feature.patch) to a second clean web directory without the regression input. Run the three Chrome journeys and extra.py as documented, then run linked/parity.py from the fixture root. Both copies produced identical tracked diffs and [output](replay.txt) matching run fourteen. Only api/requests.py, ui/api.ts and ui/pages/Mine.tsx changed. Empty context lines in the saved patch omit trailing spaces.

On the second copy the operator also compared [backend responses](backend-parity.txt) before and after the patch with fresh runner settings, an isolated database and a loopback server. Access checks, duplicate reservation, repeated approval, empty queue and one approved history row all matched. Results were never fed to the agents.

Preparation, external operator usage and independent replay are excluded. Timing includes conversation and approval delays. Costs are estimates using configured rates. Different task groupings and model responses limit what one run can establish about individual optimizations.
