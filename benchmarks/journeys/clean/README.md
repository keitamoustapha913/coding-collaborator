# Chapter House follow-up

Both sessions ran the Deliberator CLI at [230299f](https://github.com/keitamoustapha913/coding-collaborator/commit/230299f) using the [original fixture and feature request](../fixture.json). Each started in an independent directory with a fresh history and original Git tree `50c3317582f3c59dc39032e6e4252a3445346a32`. Installed dependency copies were reused. Neither session received the earlier feature patch. The operator answered discovery, reviewed the recap, corrected the plan, granted workspace and local-server permissions, and authorized execution. Live Astra and Luna agents produced the documents, plans, edits, checks and reviews.

## What required help

The [first attempt](stalled.csv) stopped after one of seven requirements. The verifier requested extra server permission, then used the wrong Python import path. The analyst added a literal placeholder tool named `cmd:executable`. The manager recognized the mistake but retrying could not remove it. Four blocked stops include the unsuccessful retry. No fabricated tool or manual change to session state was used.

The second attempt used the same first prompt. During discovery the operator specified the actual browser executable, Python package location and runner-provided settings. During planning the operator requested that UI work wait for the backend and use the isolated Chrome suite. These differences matter when interpreting speed and autonomy.

After approval, the operator provided the following guidance through Deliberator.

1. Use the existing registered FastAPI handlers with SQLite when the optional test client required an uninstalled package.
2. Describe the existing UI in a complete integration brief so the editor could report that no edit was needed after the backend fix.
3. Run Chrome and database verification in one script to retain both sets of results for review.

## Results on 14 December 2026

| Completed sessions only | [Previous](../README.md) | [Follow-up](calls.csv) |
|---|---:|---:|
| Reported tokens | 1,409,746 | 1,302,238 |
| Cached input included | 31,360 | 39,680 |
| Estimated API equivalent | $8.4485 | $7.7121 |
| First prompt through final acceptance | 35m 56s | 31m 48s |
| Active model time, overlaps counted once | 28m 32s | 28m 05s |
| Calls with usage / attempts | 94/95 | 86/87 |
| Peak reported context | 26,623 | 25,230 |
| Reported compactions | 0 | 0 |
| Blocked stops after authorization | 6 plus an exception | 3 |
| Outcomes reviewed | 8 + final | 7 + final |

The same requested behaviour was grouped differently. Each completed session and the newly stalled session lost usage for a roughly 122-second plan review timeout. Times include retries and operator response time. Tokens and costs include reported calls only. Estimates use Deliberator's configured rates, excluding the operator and independent replay. The previous benchmark involved mid-run fixes. This follow-up kept Deliberator unchanged. One pair of completions cannot isolate the effect of code changes.

The completed session used 7.6% fewer reported tokens, cost 8.7% less on the reported calls and finished 11.5% sooner. Discussion through planning dropped from 345,355 to 248,290 tokens. Execution fell only from 1,064,391 to 1,053,948 and its estimate rose from $5.52 to $5.56. Reviewer calls during execution increased from 19 to 25 and used 418,232 tokens. The UI task alone dropped from 448,368 to 220,909 tokens.

| Including unsuccessful attempts | Previous | Follow-up |
|---|---:|---:|
| Reported tokens | 1,565,697 | 1,670,857 |
| Estimated API equivalent | $9.79 | $10.15 |
| Summed session time excluding gaps | 42m 05s | 49m 02s |

## Evidence and quality

Four shared post-edit observations reduced 23 direct browser command records to 19 actual executions. Python verification scripts also ran three journeys three times, bringing the post-edit count to 28. The previous 22 direct executions plus three nested runs totalled 25. These counts exclude baseline and independent replay. Shared observations helped, but rechecking evidence across tasks consumed the savings.

The manager routed a correction for request IDs outside SQLite's integer range to the backend agent. Review verified both boundaries. The manager later reopened the backend task to recover results without changing the product. R-007 and FINAL needed combined evidence from browser journeys, database snapshots and the file audit. The final verifier recovered from a failed catalogue setup and passed review. Only R-005 had a directly observed pre-edit baseline. The other six entries remained unverified as original observations.

Replay with the [parent instructions](../README.md), replacing the patch path with `$d/clean/feature.patch`. An independent fresh copy passed the ordinary Atlas flow, Atlas and Birch cancellation, empty history, interrupted request and retry, stale actions in both directions and separate member histories. The final diff matched the replayed patch exactly. Only the three authorized files changed.

The highest-value follow-up is to pass verified observations from prerequisite tasks directly to the reviewer with the revision and source task attached. Keep a fresh final browser journey. Also validate real tool names and imports before approving a plan.
