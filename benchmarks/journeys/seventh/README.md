# Chapter House • seventh live benchmark

Deliberator [7bce0d2](https://github.com/keitamoustapha913/coding-collaborator/commit/7bce0d28a0388bbf209b82e1869e0aa47dc5b1ea) completed six outcomes and FINAL. The [independent replay](replay.txt) passed. There was one extra planning intervention and no operator input after approval. The previous run grouped the same requested behavior into seven outcomes.

| Measure | [Fourth](../autonomous/README.md) | [Fifth](../fifth/README.md) | [Sixth](../sixth/README.md) | [Seventh](calls.csv) |
|---|---:|---:|---:|---:|
| Reported tokens including cache | 454,284 | 671,275 | 1,073,073 | 1,012,374 |
| Estimated API equivalent | $3.28 | $4.58 | $7.91 | $7.51 |
| First prompt to completion | 12m 35s | 17m 00s | 28m 16s | 24m 41s |
| Active model time, overlaps counted once | 10m 00s | 13m 58s | 24m 26s | 21m 43s |
| Priced / attempted calls | 30/30 | 42/42 | 59/59 | 57/57 |
| Peak reported context | 24,520 | 23,541 | 28,443 | 26,178 |
| Reported compactions | 0 | 0 | 0 | 0 |
| Discussion through planning tokens | 160,903 | 315,347 | 444,447 | 320,873 |
| Execution tokens | 293,381 | 355,928 | 628,626 | 691,501 |
| Execution estimate | $1.87 | $1.98 | $3.99 | $4.68 |
| Execution reviewer calls | 11 | 11 | 18 | 18 |
| Stops after approval | 0 | 0 | 0 | 0 |
| Independent replay | Passed | Failed | Passed | Passed |

Compared with run six, the session saved 60,699 tokens (5.7%), approximately $0.39 (5.0% using unrounded estimates) and 3m 35s (12.7%). The [sixth report](../sixth/README.md) includes runs one through three. Run four remains the fastest passing sample. Only runs six and seven received the two regression examples in advance.

## What changed during the run

- The first nine [inputs](inputs.txt) matched run six. Discovery and document review retained owner-only cancellation, history after reload, queue removal, rebooking, existing approval and sign-in flows, HTTP 409 conflicts, the three-file limit and both books. Two automated retrievals supplied twelve missing files.
- Planning paused for explicit approval of supplemental temporary browser checks. The operator approved them through a plan revision, without expanding product scope or changing the runner. No database intervention was needed. The log did not show an automatic runner-setting correction or duplicate-procedure rejection, so this run cannot establish savings from either mechanism.
- Normal conversation and permission confirmations are separate from interventions. The operator approved workspace writes and local server access, which also allows outbound connections. Discussion through approval took 10m 05s, 19 calls and an estimated $2.83. Five planner and five plan review calls replaced seven of each in run six.
- Baseline coverage was incomplete. Two of six entries used one successful original Atlas run. The backend check failed an assertion and three entries lacked a usable pre-edit observation. Independent replay establishes finished behavior on the tested cases. It cannot reconstruct missing pre-edit observations.
- Execution took 14m 36s, 26s longer than run six. The backend edit reopened the UI outcome. One post-edit browser observation was shared across two tasks. The manager directed four retries, including a test that confused committed server state with the screen while a response was delayed, a browser connection failure and incorrect member and timing checks during FINAL. No operator edited code, supplied observations or intervened after approval.
- Planning saved 123,574 tokens while execution added 62,875. Execution reviewers consumed 358,220 tokens, compared with 39,126 for the three editing calls. FINAL alone used 156,227 tokens across seven calls, included in execution. A useful next experiment is to give the verifier a checklist of actors, timing and expected observations before its first run, while retaining fresh FINAL execution and independent review.

## Reproduction and limits

Follow the [fixture instructions](../README.md) with `--with-regressions` for the live run. The original tree was `50c3317582f3c59dc39032e6e4252a3445346a32`. Package locks, Python requirements, project examples and prompt matched run six. Installed dependencies were copied. Deliberator used a new history and a public loopback preview. The project examples were the only untracked input.

For independent replay, use a second clean original fixture without the extra project input. Apply [the generated patch](feature.patch), run the three original Chrome journeys, then extra.py and `python3 -B "$d/linked/parity.py"` from the generated directory. The resulting diff matched the live patch byte for byte. Only api/requests.py, ui/api.ts and ui/pages/Mine.tsx changed.

The [call log](calls.csv) uses millisecond offsets from the first input recorded to the second. Elapsed time includes discussion and approval delays. Estimates use Deliberator's configured model rates and exclude the operator, fixture preparation and independent replay. They are not billing records. Each run is a single sample with different model decisions and task groupings.
