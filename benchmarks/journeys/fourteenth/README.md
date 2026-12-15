# Chapter House • fourteenth live benchmark

[Deliberator fe60106](https://github.com/keitamoustapha913/coding-collaborator/commit/fe6010622f2f9d513332a57079d5cd4c1953bf06) finished all eight outcomes and fresh FINAL without operator help after approval. **Run thirteen remains cheaper and faster.** Planning and FINAL used fewer tokens this time, but the other execution steps more than offset those savings.

| Measure | [Run 12](../twelfth/README.md) | [Run 13](../thirteenth/README.md) | [Run 14](calls.csv) |
|---|---:|---:|---:|
| Tokens including cached input | 1,091,707 | 737,811 | 762,969 |
| Estimated API equivalent | $5.88 | $3.89 | $4.32 |
| First prompt through last call | 23m 24s | 23m 44s | 24m 02s |
| Active calls, overlaps counted once | 19m 53s | 19m 50s | 19m 28s |
| First prompt to approval | 7m 24s | 7m 46s | 6m 31s |
| Priced / attempted calls | 56/56 | 40/40 | 44/44 |
| Peak reported context | 29,244 | 30,852 | 30,730 |
| Reported compactions | 0 | 0 | 0 |
| Discussion through planning tokens | 166,764 | 165,175 | 117,444 |
| Execution including FINAL | 924,943 | 572,636 | 645,525 |
| Execution estimate | $4.35 | $2.40 | $3.21 |
| Execution verifier / reviewer calls | 21 / 20 | 11 / 12 | 14 / 16 |
| FINAL attempts | 3 | 2 | 1 |
| FINAL tokens | 135,601 | 100,442 | 59,011 |
| Extra planning interventions / stops after approval | 0 / 0 | 0 / 0 | 0 / 0 |
| Independent replay | Passed | Passed | Passed |

Compared with run thirteen, tokens rose 25,158 (3.4%), estimated cost rose 10.9% and elapsed time rose 18 seconds (1.3%). Active call time fell about 22 seconds. The remaining time includes operator delays, checks and orchestration. Compared with run twelve, tokens fell 30.1% and cost fell 26.6%, with about 37 seconds more elapsed time.

## What changed

The thirteen [inputs](inputs.txt) matched run thirteen exactly. SPEC and BLUEPRINT covered the same eight outcomes and four screens. Queue removal and rebooking swapped requirement numbers. The plan retained both regression cases, the three-file scope, the normal approval journey, both titles and existing authentication. The first planning review passed. The operator approved workspace writes and local server access, which also allows outbound connections. No later clarification, grant or manual result was needed.

Planning saved 47,731 tokens. FINAL saved 41,431 tokens (41.3%). All other execution steps together used 114,320 more tokens. The [handoff flags](handoffs.csv) refer to one-based [call rows](calls.csv).

- One shared browser check recorded seven original observations for four outcomes. The first edit kept the original empty history display. Only two product editing calls were needed, down from three. The reviewer asked for a separate ordinary approval and reload check on R-001.
- The original R-005 backend check timed out and stayed marked failed. Two post-edit attempts also timed out. A preparation repair did not eliminate this problem. The project manager automatically switched the verification work to Astra and requested a change to how the script awaited requests. The third post-edit check passed review. Calls solely attributed to R-005, excluding baseline, rose from 105,254 to 147,524 tokens.
- R-003 and R-008 listed the ordinary Atlas command before editing but omitted it from their post-edit command lists. Reviewers separately asked for that evidence on the integrated revision. R-008 alone needed four review calls. A useful next improvement is to identify shared post-edit preservation checks during planning and bind each to the relevant requirements.
- FINAL included five checkpoints and five linked backend cases. The new script took 179 seconds to generate, up from 150 seconds. It passed on its first attempt, including the distinction between aborting delivery and withholding a successful response after commit. FINAL cost an estimated $0.27, down from $0.52.

## Independent checks and limitations

Follow the [fixture instructions](../README.md) with fresh history, the public loopback preview and --with-regressions. Both clean starting trees matched 50c3317582f3c59dc39032e6e4252a3445346a32. Installed dependencies were copied from run thirteen. Ordinary Atlas passed before the first prompt.

Apply the [generated patch](feature.patch) to a second clean web directory without the regression file. Run the three Chrome journeys and extra.py as documented, then run linked/parity.py from the fixture root. Both copies produced identical tracked diffs and [output](replay.txt) matching run thirteen. Only api/requests.py, ui/api.ts and ui/pages/Mine.tsx changed. Empty context lines in the saved patch omit trailing spaces.

Because the original backend check timed out, the operator also compared [these HTTP results](backend-parity.txt) on the separate original and patched app using the unmodified runner configuration, a temporary database and a loopback server. Both runs matched, including rejected duplicate reservation and repeated approval, empty queue and one approved history row. This comparison was outside Deliberator and never fed into its workflow. It does not erase the missing automatic baseline.

Totals exclude preparation, external operator usage and independent checks. Estimates use the same configured rates and unrounded measurements. A single run cannot isolate the effect of individual code changes or establish repeatability.
