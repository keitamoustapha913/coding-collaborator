# Four clean Deliberator runs

On 14 December 2026 all four products passed the same independent checks as the [previous runs](../README.md). Three ran from plan approval to completion without operator help. The full-stack app needed four stops and cost 17.6% more to verify and build overall.

## Previous → clean run

| Project | Tokens | Estimated USD | Elapsed | Active | Stops |
|---|---:|---:|---:|---:|---:|
| Perl CLI | 373,311 → 216,660 | 1.7541 → 0.6521 | 12:55 → 5:52 | 7:19 → 4:34 | 2 → 0 |
| Node monorepo | 433,523 → 278,951 | 2.0006 → 0.9323 | 15:30 → 6:41 | 9:09 → 5:23 | 3 → 0 |
| Python library | 632,725 → 213,204 | 3.1235 → 0.6242 | 18:15 → 6:02 | 13:18 → 4:33 | 3 → 0 |
| Full stack | 4,549,864 → 1,827,802 | 5.5656 → 6.5429 | 33:09 → 23:51 | 28:11 → 19:59 | 7 → 4 |

Across the four projects, usage fell from **5,989,423 to 2,536,617 tokens** (57.6%) and the built-in API-equivalent estimate fell from **$12.4438 to $8.7516** (29.7%). Stops fell from **15 to 4**. Summed elapsed times fell from **79:49 to 42:26** (46.8%) and active model time from **57:56 to 34:28**. Projects overlapped. These sums measure project time, not time spent waiting for all four together.

Times use minutes and seconds. Elapsed runs from the first prompt through Deliberator's completion event, including answers, corrections, approvals, waiting and retries. Active time merges overlapping model calls within each project. Stops count recorded implementation blocks after approval. Routine discovery, plan decisions and pre-approval clarifications are separate. Dollar figures are estimates, not charges. Separate operator work, smoke checks, independent verification and post-run development are excluded.

[New calls](calls.csv) and [previous calls](../calls.csv) include model, role, task, reasoning effort, timing and usage. Calls fell from 249 to 156, including 27 for Perl, 31 for Node, 27 for Python and 71 for the web app. Totals include cached input, which fell from 3,618,304 to 1,061,888 tokens. Neither round reported compaction. The largest recorded context peak increased from 26,960 to 27,953 tokens.

| Selected role | Calls | Tokens | Estimated USD |
|---|---:|---:|---:|
| Browser verifier | 17 → 8 | 3,974,887 → 1,169,886 | 1.8087 → 2.2029 |
| Reviewer | 57 → 34 | 551,729 → 349,323 | 3.9266 → 2.1609 |
| Manager | 30 → 10 | 274,508 → 113,733 | 2.3476 → 0.9322 |
| Verifier | 50 → 30 | 396,610 → 233,928 | 1.6658 → 0.5953 |
| Implementer | 11 → 7 | 83,931 → 56,827 | 0.2069 → 0.1070 |

**Why the web price rose.** Most of the saved browser tokens were on Luna, including substantial cached input. The previous browser verifier made ten Luna calls and seven Astra calls. All eight new browser verifier calls used Astra. Across the whole web project Astra usage grew from 1,396,363 to 1,630,585 tokens and its estimate rose from $5.4763 to $6.5234. Repeated verification and review made this project more expensive even though it finished 9:18 sooner.

## Method and limits

Deliberator stayed at [22fa80f](https://github.com/keitamoustapha913/coding-collaborator/commit/22fa80f) throughout this round. Each project started from the [same source files and initial prompt](../fixtures.json) in a new Git repository with separate empty Deliberator history. Live Astra 6.3 and Luna 6 agents used the Codex app server for discovery, conversation, specifications, blueprints, planning, implementation and independent review. The operator answered as the user, checked the agreed behavior and granted access. Deliberator made all product edits. No prior patch or session was used as input.

For the web project the operator started the local preview and set DELIBERATOR_PREVIEW_URL to http://127.0.0.1:39147/ and DELIBERATOR_EVIDENCE_FILES to a JSON array containing the disposable database's absolute path before launching Deliberator. The latter opts in to content fingerprints. A separately seeded copy ran on port 39148 for independent checks. No external service or production account was used.

The previous round involved restarts and code fixes during execution. This round used a fixed version and added the database fingerprint. One trial per small purpose-built project cannot isolate the effect of each improvement or predict performance on a large production repository. The checks measure agreed behavior and scope. They do not measure every aspect of maintainability or user understanding.

## Quality and autonomy

All 18 outcomes and all four final journeys passed review in each round. The unchanged product checks passed on the actual workspaces and again on new copies with the saved patches applied.

* **Perl CLI, 4/4 plus final.** Tested maximum and default sum behavior with negative, single, mixed and repeated values.
* **Node monorepo, 4/4 plus final.** Checked both programs, flag position, formatting and unchanged shared code. An inline module failed to launch during verification. The manager recovered without operator help.
* **Python library, 4/4 plus final.** Verified normalization, exact prefix handling, argument conventions, empty values and exports.
* **Web catalogue, 6/6 plus final.** Checked layout, both API responses, changed seed data, request failure, recovery, out-of-order responses and SQLite failure on a disposable copy. The database matched its original digest and the independent reference. The additional test covers the edited page's first-load failure, a failed uncheck and a late default response. Both saved versions passed these extra assertions in separate replays.

Pre-edit execution was incomplete. Of 18 original checks, 14 were observed. One file-scope check each in Perl and Python had no declared runtime. One Node script failed to launch and one Python audit lacked a browser. Original source records and related checks remained available. A passing final result does not turn a missing original observation into a pass.

During discovery the operator corrected a reference to moving a checkbox because the control was new. During planning the operator requested a revision when a duplicate preview setting prevented automatic replay. Both interactions are included. After approval, nine planned browser replays ran, including rechecks and the final journey. The manager recovered from an early request for checkbox integration before wiring existed. Three subsequent blocks involved first-load failure, delayed responses and transferring observations between the local runner and fallback verifier. The operator independently ran Chrome and supplied the exact results. The fourth block required an operator observation about installations after inspecting recorded actions. No installation was observed. The session log is not a system-wide command trace. No extra permissions were granted.

## After measurement

Follow-up changes recognize the configured preview even when listed as a browser tool setting, disclose recording during approval, replay preservation checks on the edited app, pass fresh observations into fallback verification and review, summarize recorded actions for audits and launch static Node imports in module mode. Planning also checks for circular verification dependencies. The saved web plan was exercised with the revised local runner. These fixes have no new end-to-end performance measurement.

## Replay the finished products

Use the [previous prerequisites](../README.md#replay-the-finished-products-locally) and run from the project root. This repeats the behavioral tests without spending model tokens.

```bash
export DELIBERATOR_ROOT="$PWD"
d="$PWD/benchmarks/four-repos"
work=$(python3 -B "$d/prepare.py") || exit 1
cd "$work" || exit 1
for i in cli mono library web; do git -C "$i" apply "$d/clean/$i.patch" || exit 1; done
python3 -B "$d/serve.py" --check --additional
```
