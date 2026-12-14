# Full-stack catalogue • third live run

On 14 December 2026 Deliberator [c1dc8c6](https://github.com/keitamoustapha913/coding-collaborator/commit/c1dc8c6) completed the catalogue change in **7m 43s**. All six requirements and the final journey passed review. No operator input was needed between plan approval and completion.

| Measure | [First](../README.md) | [Second](../clean/README.md) | Third |
|---|---:|---:|---:|
| Total tokens | 4,549,864 | 1,827,802 | 278,103 |
| Cached input included | 3,504,640 | 1,004,416 | 0 |
| Estimated USD | 5.5656 | 6.5429 | 1.6426 |
| Elapsed from first prompt | 33:09 | 23:51 | 7:43 |
| Active model time | 28:11 | 19:59 | 6:06 |
| Model calls | 75 | 71 | 28 |
| Interactive browser verifier calls | 17 | 8 | 0 |
| Recorded blocks after approval | 7 | 4 | 0 |
| Peak reported context | 26,960 | 27,953 | 16,787 |
| Reported compactions | 0 | 0 | 0 |
| Approved outcomes | 6 + final | 6 + final | 6 + final |

Compared with the second run, total tokens fell 84.8%, the estimate fell 74.9% and elapsed time fell 67.6%. Against the first run the reductions were 93.9%, 70.5% and 76.7%. Time is in minutes and seconds. Elapsed includes operator replies and retries. Active time merges overlapping model calls. Costs are Deliberator's built-in API-equivalent estimates. The measurements exclude independent checks, benchmark preparation and development work.

## How the run worked

The operator started the same disposable local preview, configured the same database fingerprint as in round two and launched a new session in a fresh repository. The [initial prompt and original files](../fixtures.json) were identical. The operator selected Explore, answered what should change and stay the same, reviewed the recap and documents, allowed local browser interaction and approved the plan. No plan revision was needed. No product edits or implementation evidence came from the operator. Deliberator used live Astra 6.3 and Luna 6 calls through the Codex app server. Its code stayed fixed from discovery to completion.

The specification and blueprint covered control placement, filtering, restoration, SQLite selection, change boundaries and desktop interaction. The latest response rule was included in the blueprint. All six pre-edit checks recorded observations. After the checkbox and query edits, the integration agent added a request counter so stale responses cannot replace a newer selection.

The [28 calls](calls.csv) break down as follows.

| Phase | Calls | Tokens | Estimated USD |
|---|---:|---:|---:|
| Conversation, documents, analysis, plan and plan review | 9 | 89,760 | 0.7251 |
| Task analysis and editing | 9 | 84,763 | 0.0104 |
| Independent reviews including final | 10 | 103,580 | 0.9071 |

The local Playwright runner executed [ten recorded browser checks](observations.txt), including three rechecks after edits and a fresh final journey. Run 6 shows both delayed-response directions, a failed filter request and a separate first-load failure. Astra reviewed the evidence each time. The previous run spent 1,169,886 tokens on interactive browser verifier calls alone. In this run the planned steps were sufficient. No fallback browser agent or manager escalation was needed. The new fallback model routing was unit-tested but did not contribute to this result.

## Quality and limits

The [patch](web.patch) changes only catalog.py and site/index.html. The database matched its original digest and the independently seeded copy. Independent checks passed on the completed workspace and on fresh replays of all three saved patches. These covered actual Chrome layout, request URLs and bodies, alternative SQLite rows and empty results, failed initial and subsequent requests, both late-response directions, recovery and a database failure on a disposable copy. The external database fault test is separate from Deliberator's automated review.

This is one trial on a small HTML and JavaScript frontend, Python HTTP server and SQLite database. The first run included fixes and restarts. The third includes both the follow-up fixes from round two and this round's changes. Plans and model outputs varied. The results cannot assign savings to individual changes or predict autonomy on a larger application.

## Replay without model calls

Use the [original prerequisites](../README.md#replay-the-finished-products-locally) from the project root.

```bash
export DELIBERATOR_ROOT="$PWD"
d="$PWD/benchmarks/four-repos"
work=$(python3 -B "$d/prepare.py") || exit 1
cd "$work" || exit 1
git -C web apply "$d/full-stack/web.patch" || exit 1
python3 -B "$d/serve.py" --check --web-only --additional
```
