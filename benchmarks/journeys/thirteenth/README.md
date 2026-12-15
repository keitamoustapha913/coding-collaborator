# Chapter House • thirteenth live benchmark

[Deliberator aaa9679](https://github.com/keitamoustapha913/coding-collaborator/commit/aaa9679f348b214fb42b4b3566c6630d4d477fcc) completed all eight outcomes and fresh final verification without intervention after approval. Both independent replays produced [the same results](replay.txt) as run twelve.

| Measure | [Run 12](../twelfth/README.md) | [Run 13](calls.csv) |
|---|---:|---:|
| Tokens including cached input | 1,091,707 | 737,811 |
| Estimated API equivalent | $5.88 | $3.89 |
| First prompt through last call | 23m 24s | 23m 44s |
| Active calls, overlaps counted once | 19m 53s | 19m 50s |
| Time from first prompt to approval | 7m 24s | 7m 46s |
| Priced / attempted calls | 56/56 | 40/40 |
| Peak reported context | 29,244 | 30,852 |
| Reported compactions | 0 | 0 |
| Discussion through planning tokens | 166,764 | 165,175 |
| Execution tokens | 924,943 | 572,636 |
| Execution estimate | $4.35 | $2.40 |
| Verifier / reviewer calls in execution | 21 / 20 | 11 / 12 |
| Final attempts | 3 | 2 |
| Extra planning interventions / stops after approval | 0 / 0 | 0 / 0 |

Run thirteen saved **353,896 tokens (32.4%) and an estimated $1.99 (33.8%)**. Elapsed time rose 19.42 seconds. Approval came about 22 seconds later and active model time fell about three seconds. The experiment shows no meaningful speed gain. Run nine used 769,968 tokens and cost an estimated $4.47 in 23m 28s.

## Understanding and execution

All thirteen [inputs](inputs.txt) matched run twelve byte for byte. The specification combined authentication with ordinary borrowing and approval. The other outcomes still cover pending-only cancellation, history after reload, release and rebooking, queue removal, ownership and conflicts, the three-file limit and both books. The plan retained both supplied regression cases. Its reviewer requested three more frontend files and a browser plan revision before the normal workspace write and local server approvals. Local server permission also enables outbound connections.

Planning saved 1,589 tokens. Execution saved 352,307 (38.1%). One shared baseline call used 14,639 tokens and 65 seconds to record three observations for R-001 and R-006 before editing. The reviewer later caught a new loading message that changed the original empty history view. The implementer restored the original behavior. The backend verifier also had to switch to settings from the existing project runner. Both corrections were autonomous.

The initial FINAL check delayed the outgoing request instead of the response after the database update. It also missed duplicate reservation, repeated approval and cancellation while signed out. The reviewer requested a focused correction. All checks ran again and passed. FINAL used 100,442 tokens versus 135,601, but its estimated cost rose from $0.47 to $0.52. Its first script alone took 150 seconds to generate. The checklist still needs independent review of what the script actually observes.

Verifier and reviewer calls together fell from 871,535 to 484,053 tokens. Analysis and editing rose from 53,408 to 88,583. The [handoff flags](handoffs.csv) refer to one-based call rows. No separate script preparation repair was reported. Different task grouping and model responses prevent attributing the savings to any one change.

## Reproduction

Follow the [fixture instructions](../README.md) with fresh history, the public loopback preview and --with-regressions. Both starting trees matched 50c3317582f3c59dc39032e6e4252a3445346a32. Installed dependencies were copied from run twelve. The original Atlas journey passed before the first prompt.

Apply the [patch](feature.patch) in a second clean web directory without the supplied regression file. Run the three browser journeys and extra.py as documented, then run linked/parity.py from the fixture root. Both copies produced identical tracked diffs and output. Only api/requests.py, ui/api.ts and ui/pages/Mine.tsx changed. Empty context lines in the saved patch omit trailing spaces.

Estimates use configured rates and unrounded measurements. Timing includes discussion and approval delays. Fixture setup, external operator usage and independent replay are excluded. The autonomy result applies to this run after approval.
