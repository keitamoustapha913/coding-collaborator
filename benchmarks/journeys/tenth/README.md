# Chapter House • tenth live benchmark

Deliberator [1200504](https://github.com/keitamoustapha913/coding-collaborator/commit/120050487751c71a22437fdec9a468a97cf907a8) passed eight outcomes and FINAL in **30m 51s**. It stopped once after approval for help running a queue check. The [independent replay](replay.txt) passed and produced the same test output as run nine. Run nine remains the fastest autonomous run with the two regression examples supplied in advance.

| Measure | [Seventh](../seventh/README.md) | [Eighth](../eighth/README.md) | [Ninth](../ninth/README.md) | [Tenth](calls.csv) |
|---|---:|---:|---:|---:|
| Tokens including cached input | 1,012,374 | ≥1,274,346 | 769,968 | 1,251,666 |
| Estimated API equivalent | $7.51 | ≥$9.30 | $4.47 | $7.62 |
| First prompt to completion | 24m 41s | 36m 26s | 23m 28s | 30m 51s |
| Active call time, overlaps counted once | 21m 43s | 31m 35s | 19m 50s | 24m 45s |
| Priced / attempted calls | 57/57 | 70/73 | 43/43 | 63/63 |
| Peak reported context | 26,178 | 30,323 | 27,185 | 31,809 |
| Reported compactions | 0 | 0 | 0 | 0 |
| Discussion through planning tokens | 320,873 | 120,486 | 165,128 | 165,764 |
| Execution tokens | 691,501 | ≥1,153,860 | 604,840 | 1,085,902 |
| Execution estimate | $4.68 | ≥$8.15 | $3.04 | $6.10 |
| Execution reviewer calls | 18 | 25 | 15 | 23 |
| Extra planning interventions | 1 | 0 | 0 | 0 |
| Stops after approval | 0 | 1 | 0 | 1 |
| Independent replay | Passed | Passed | Passed | Passed |

Compared with run nine, usage rose by 481,698 tokens (62.6%), estimated cost by $3.16 (70.7%) and elapsed time by about 7m 22s (31.4%). Differences use unrounded measurements. Run ten finished 5m 35s sooner than run eight, whose three unmetered calls make its usage and cost lower bounds.

## Agreement and autonomy

The first thirteen [inputs](inputs.txt) matched run nine through approval. Discovery, SPEC and BLUEPRINT retained the same eight outcomes, both books, owner-only pending cancellation, history after reload, queue removal, release and rebooking, HTTP 409 conflicts, normal approval and authentication, and the three-file limit. Review obtained four more source files and revised three assignments automatically. The operator approved workspace writes, local servers (also allowing outbound connections) and the plan. Discussion through approval took 7m 23s and $1.52. Both supplied regressions remained required.

All eight baseline entries had observations. Four reused the initial Atlas journey, so the count overstates the number of independent checks. The backend and typed API client were edited first. The UI edit reopened backend verification, which reran the existing script. Two editing calls used 23,117 tokens. All later corrections concerned verification.

R-004 imported the application directly outside the runner's Python environment. Other checks continued until Deliberator stopped at 5/8 verified. The operator used one resolution message and confirmation to direct the verifier to the existing runner helpers. The manager retried verification. No operator edited files, installed packages, granted extra permissions or supplied observations. The reviewer later corrected a browser response status check. Verification confirmed the cancelled request left the queue before rebooking and the librarian approved the replacement ID.

## Where the extra work went

Execution took 23m 28s. It accounted for 481,062 of the 481,698 additional tokens. The task totals below include every role assigned to that task.

| Execution task | Run nine | Run ten | Difference |
|---|---:|---:|---:|
| Combined browser and backend checks (R-008) | 19,332 | 199,515 | +180,183 |
| Original versus edited borrowing (R-006) | 113,254 | 240,475 | +127,221 |
| Queue refresh (R-004) | 18,285 | 119,216 | +100,931 |
| Rebooking (R-003) | 41,859 | 126,527 | +84,668 |
| FINAL | 43,641 | 98,863 | +55,222 |
| Member controls (R-001) | 244,375 | 104,648 | −139,727 |

Run ten assigned seven supplemental procedures versus five in run nine. R-008 required a fresh backend check and the reviewer lacked parts of the earlier browser evidence. A subsequent test incorrectly expected an already open history page to refresh automatically. R-006 required reconstructing the original app, correcting a mistyped file fingerprint and repeating the comparison on the edited version. FINAL ran twice to show an approved Atlas request without Cancel after reload. Different plans and retries prevent attributing the overall difference to a single code change.

## What the optimizations actually did

- All 18 supplemental records had a repair fingerprint, including 11 with a literal redaction marker. Run nine had two eligible records out of ten. Seven approved scripts were retained. No approved supplemental replay was logged. Eligibility alone does not establish savings.
- Six focused Luna calls used 55,596 tokens. Three applied the correction without full sources (R-001, R-002 and FINAL). Three restored full context (R-003, R-006 and R-008), adding 26,220 tokens before the larger calls. The R-001 repair took 10.7s and 8,973 tokens versus 52.1s and 21,832 tokens for a related but different correction in run nine.
- The scheduler proposed grouping R-003 and R-006 but the call log shows separate reviews. No multi-outcome reviewer call occurred. Twenty requests indexed repeated report lines and fourteen shared exact data within a request. Counts overlap. Execution reviewers consumed 572,543 tokens and $4.86. [Handoff flags](handoffs.csv) reference one-based rows in the [call log](calls.csv).
- The clearest next experiment is to carry the proven runner setup and exact baseline fingerprints into subsequent checks, retrieve missing observations by requirement before regenerating tests, and send full context immediately for original-source reconstruction. Keep fresh final execution and independent review.

## Reproduction and limits

Follow the [fixture instructions](../README.md) with `--with-regressions` for the live run. Both clean trees matched `50c3317582f3c59dc39032e6e4252a3445346a32`. The prompt, package lock, Python requirements and regressions matched run nine. Installed dependencies were copied. The original Atlas CLI passed before starting with fresh Deliberator history and a public loopback preview.

Apply [the generated patch](feature.patch) to a second original fixture without the regression input. From web run `python3 -B tests/run.py` with Atlas, Atlas Cancel and Birch Cancel in turn. From the fixture root run `python3 -B extra.py` and `python3 -B "$d/linked/parity.py"`. All passed, including interrupted retry, pending controls, stale actions, ownership, separate histories and both out-of-range IDs. Only api/requests.py, ui/api.ts and ui/pages/Mine.tsx changed. The live and replay diffs matched byte for byte. The saved patch suppresses trailing spaces on empty context lines.

Offsets start at the first input recorded to the second. Elapsed time includes discussion, approvals and the stop. Estimates use Deliberator's configured rates, exclude the operator, fixture preparation and replay, and do not represent a billing statement. This is one sample on a small application.
