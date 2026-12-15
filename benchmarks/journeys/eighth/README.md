# Chapter House • eighth live benchmark

The [independent replay](replay.txt) passed. Planning was faster, but final verification needed one operator intervention. Compared with run seven, recorded usage rose by 261,972 tokens (25.9%), estimated cost by $1.79 (23.8%) and elapsed time by 11m 45s (47.6%). Three calls lacked usage data, so the token and cost increases are lower bounds.

| Measure | [Sixth](../sixth/README.md) | [Seventh](../seventh/README.md) | [Eighth](calls.csv) |
|---|---:|---:|---:|
| Reported tokens including cache | 1,073,073 | 1,012,374 | 1,274,346+ |
| Estimated API equivalent | $7.91 | $7.51 | $9.30+ |
| First prompt to completion | 28m 16s | 24m 41s | 36m 26s |
| Active call time, overlaps counted once | 24m 26s | 21m 43s | 31m 35s |
| Priced / attempted calls | 59/59 | 57/57 | 70/73 |
| Peak reported context | 28,443 | 26,178 | 30,323 |
| Reported compactions | 0 | 0 | 0 |
| Discussion through planning tokens | 444,447 | 320,873 | 120,486 |
| Execution tokens | 628,626 | 691,501 | 1,153,860+ |
| Execution estimate | $3.99 | $4.68 | $8.15+ |
| Execution reviewer calls | 18 | 18 | 25 |
| Extra planning interventions | 2 | 1 | 0 |
| Stops after approval | 0 | 0 | 1 |
| Independent replay | Passed | Passed | Passed |

## What the agents did

Deliberator [de58e06](https://github.com/keitamoustapha913/coding-collaborator/commit/de58e063f9c851f2b9d46a23e6a4b6fb6b6ba999) started with a fresh history and a public loopback preview. The first nine [inputs](inputs.txt) matched run seven. Discussion, discovery, SPEC and BLUEPRINT retained the same scope. A member can cancel only their own pending request. It stays in history after reload, leaves the librarian queue and frees the book for another member. Approvals still reserve books. Invalid cancellation attempts must leave state unchanged.

The planner split this work into eleven outcomes, up from six. The plan passed on its first review. The operator approved workspace writes, local servers (which also enable outbound connections) and the plan. No corrective planning input was needed. Discussion through approval took 6m 25s and nine calls, down from 10m 05s and nineteen calls. This saved 200,387 tokens (62.5%) and about $1.68 before execution.

Ten of eleven baseline entries were marked observed, up from two of six. Several relied on the same original Atlas journey. That count does not establish ten separate checks or prove every detail of account switching. The remaining backend baseline timed out. Review later required comparisons with retained original sources for booking, approval and sign-out. The failed pre-edit entry remains in the baseline.

Two editing calls changed only api/requests.py, ui/api.ts and ui/pages/Mine.tsx. The manager retried a verifier that kept acting as a signed-in user after logout. Three overlapping verification calls for R-003, R-007 and R-008 ended together without usage data. The manager retried those checks and all eleven outcomes passed review.

## Why the whole run took longer

Execution took 30m 01s, up from 14m 36s. The two edits used 19,188 tokens. Execution reviewers used 524,465. FINAL alone accounted for 407,627 tokens across 16 calls, up from 156,227 across seven. FINAL includes calls from several roles and should not be added to the role totals.

The verifier ran FINAL six times. Review required evidence during a delayed response and after switching users. A check incorrectly expected an empty queue while Birch was still pending. Another attempt lost database evidence to verbose output. A shorter report then hid a browser error. Once exposed, the error showed that “Catalogue” matched both a navigation control and a heading.

At 33m 09s Deliberator stopped despite already having a precise reviewer recommendation. The operator relayed that recommendation through `resolve FINAL` and confirmed it. The manager directed a verification-only retry using exact headings. The fresh combined run passed. No operator edited code, changed the runner or supplied observations. The main opportunity is to retain the working verification steps and correct only the faulty check before rerunning the complete suite. Preserve error details alongside concise results.

## Reproduction and limits

Follow the [fixture instructions](../README.md) with `--with-regressions` as in runs six and seven. The original tree was `50c3317582f3c59dc39032e6e4252a3445346a32`. Package locks, Python requirements, project examples and prompt matched run seven. Installed dependencies were copied. The regression examples were the only untracked project input.

Apply [the generated patch](feature.patch) to a second original fixture without the regression input. From web run `python3 -B tests/run.py` with Atlas, Atlas Cancel and Birch Cancel in turn. From the fixture root run `python3 -B extra.py` and `python3 -B "$d/linked/parity.py"`. All passed, including the interrupted retry and both out-of-range IDs. The replay diff matched the live patch byte for byte.

Offsets in the [call log](calls.csv) start at the first input recorded to the second. Elapsed time includes approvals, the stop and all failed attempts. Blank usage fields denote missing measurements. Cost uses configured model rates and excludes the operator, fixture preparation and independent replay. Each run is a single sample with different task groupings. These estimates are not billing records.
