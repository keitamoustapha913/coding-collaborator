# Chapter House • eleventh live benchmark

[Deliberator 6b6b6a6](https://github.com/keitamoustapha913/coding-collaborator/commit/6b6b6a60daddd0b72642f972b1aad4e4b1039add) passed ten requirements and FINAL. The [patch](feature.patch) passed [independent replay](replay.txt). **Execution needed three operator interventions after approval.** Run nine remains the fastest autonomous result in this comparison.

| Measure | [Ninth](../ninth/README.md) | [Tenth](../tenth/README.md) | [Eleventh](calls.csv) |
|---|---:|---:|---:|
| Tokens including cached input | 769,968 | 1,251,666 | 1,646,432 |
| Estimated API equivalent | $4.47 | $7.62 | $11.83 |
| First prompt through last call | 23m 28s | 30m 51s | 48m 02s |
| Active calls, overlaps counted once | 19m 50s | 24m 45s | 38m 50s |
| Priced / attempted calls | 43/43 | 63/63 | 87/87 |
| Peak reported context | 27,185 | 31,809 | 33,145 |
| Reported compactions | 0 | 0 | 0 |
| Discussion through planning tokens | 165,128 | 165,764 | 403,449 |
| Execution tokens | 604,840 | 1,085,902 | 1,242,983 |
| Execution estimate | $3.04 | $6.10 | $8.09 |
| Execution reviewer calls | 15 | 23 | 23 |
| Extra planning interventions | 0 | 0 | 2 |
| Stops after approval | 0 | 1 | 3 |
| Independent replay | Passed | Passed | Passed |

Compared with run ten, tokens increased 31.5%, estimated cost 55.1% and elapsed time 55.7%. Compared with run nine the increases were 113.8%, 164.8% and 104.6%. Estimates use the same configured rates and unrounded records. Wall time includes operator response and polling delays. Preparation, independent replay and operator model usage are excluded. The comparison measures this run as a whole. Different task boundaries, agent responses and retries prevent isolating the effect of any single change.

## Agreement and planning

The first nine [inputs](inputs.txt) matched run ten through the request to plan. SPEC and BLUEPRINT each described ten outcomes, including separate conflict handling and sign-in checks. They retained the ownership rule, reload history, queue refresh, rebooking, normal borrowing and the three-file limit. Both regression examples remained required.

Planning needed a retry over verification ordering and tool selection. A second intervention replaced unavailable httpx with checks using existing tools. The revised plan asked again for workspace writes and local server access, which also allows outbound connections. No packages were added. The operator approved the plan at about 14m 18s. Planning and plan review alone used 318,032 tokens across 12 calls. Discussion through planning accounted for 237,685 of the 394,766 additional tokens versus run ten.

## Why execution stopped

1. The UI task R-001 had no enforced dependency on backend task R-005. Five cancellation checks ran before the endpoint existed. The reviewer identified the problem, but the manager kept retrying the check. Calls 26–38 spent 243,484 tokens before backend work began. After R-005 and R-006 passed, the operator resumed the blocked UI check.
2. A child Python process tried to import an unavailable helper. The one-time import recovery excludes previously escalated tasks. The operator redirected verification to the working server helpers and HTTP calls.
3. The manager asked for changes to a fixed command that the verifier could not edit. The operator retained that command as a separate smoke test and requested the complete ordered sequence within the supplemental run. The reviewer accepted the fresh evidence.

R-001 consumed 622,969 tokens and $5.30 across 32 calls. The two product edits together took 24,204 tokens. No operator edited product files or supplied test results. A useful next experiment is to enforce backend readiness before starting integrated UI checks and prevent retrying unchanged prerequisites.

## Verification and reproduction

The [handoff flags](handoffs.csv) use one-based data rows from the [call log](calls.csv). R-003 and R-004 shared one review request. R-010 passed a second specialist review without another test execution. R-002 and FINAL used focused repairs. FINAL repeated the suite to prove the pending button remained disabled while the actual successful retry response was held. No further intervention was needed.

Follow the [fixture instructions](../README.md) with `--with-regressions` and fresh history. The live and replay trees both started at `50c3317582f3c59dc39032e6e4252a3445346a32`. The prompt, package lock, Python requirements and regressions matched run ten. Installed dependencies were copied. The original Atlas journey passed before live discovery with a loopback preview.

Apply the patch in a second clean web directory without the regression input. Run `python3 -B tests/run.py` with Atlas, Atlas Cancel and Birch Cancel in turn. Run `python3 -B extra.py` and the benchmark's `linked/parity.py` from the generated fixture root. Both independent runs passed with identical output, including interrupted retry, stale actions, ownership and both out-of-range IDs. The replay and final live diffs matched byte for byte. Only api/requests.py, ui/api.ts and ui/pages/Mine.tsx changed. Empty context lines in the saved patch omit trailing spaces.
