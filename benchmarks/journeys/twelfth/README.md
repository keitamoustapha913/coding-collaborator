# Chapter House • twelfth live benchmark

[Deliberator cdfb082](https://github.com/keitamoustapha913/coding-collaborator/commit/cdfb0828998efa762fdf4ffe5fd467c5c757ab7a) passed nine requirements and fresh FINAL in **23m 24s**. It required no extra planning input and no operator intervention after approval. The [generated patch](feature.patch) passed two independent replays with [identical output](replay.txt).

| Measure | [Ninth](../ninth/README.md) | [Tenth](../tenth/README.md) | [Eleventh](../eleventh/README.md) | [Twelfth](calls.csv) |
|---|---:|---:|---:|---:|
| Tokens including cached input | 769,968 | 1,251,666 | 1,646,432 | 1,091,707 |
| Estimated API equivalent | $4.47 | $7.62 | $11.83 | $5.88 |
| First prompt through last call | 23m 28s | 30m 51s | 48m 02s | 23m 24s |
| Active calls, overlaps counted once | 19m 50s | 24m 45s | 38m 50s | 19m 53s |
| Priced / attempted calls | 43/43 | 63/63 | 87/87 | 56/56 |
| Peak reported context | 27,185 | 31,809 | 33,145 | 29,244 |
| Reported compactions | 0 | 0 | 0 | 0 |
| Discussion through planning tokens | 165,128 | 165,764 | 403,449 | 166,764 |
| Execution tokens | 604,840 | 1,085,902 | 1,242,983 | 924,943 |
| Execution estimate | $3.04 | $6.10 | $8.09 | $4.35 |
| Execution reviewer calls | 15 | 23 | 23 | 20 |
| Extra planning interventions | 0 | 0 | 2 | 0 |
| Stops after approval | 0 | 1 | 3 | 0 |
| Independent replay | Passed | Passed | Passed | Passed |

Compared with run eleven, this run saved **554,725 tokens (33.7%), $5.95 (50.3%) and 24m 37s (51.3%)**. Compared with run ten, tokens decreased 12.8%, cost 22.9% and elapsed time 24.1%. Run nine remains the efficiency reference. Run twelve finished four seconds sooner but used 41.8% more tokens and cost 31.6% more. Active call time was about three seconds longer.

## What changed in the workflow

The thirteen [operator inputs](inputs.txt) match run ten through approval. SPEC and BLUEPRINT grouped the same behavior into nine outcomes. The API outcome included the 409 conflict handling that run eleven listed separately. Both books, member ownership, history after reload, queue removal, release and rebooking, ordinary approval, sign-in and sign-out, the three-file limit and both supplied regression cases stayed in scope.

The reviewer retrieved api/main.py and requested changes to R-003, R-009 and the final journey. Deliberator repaired those sections and reviewed the plan again. The operator approved workspace writes and local server access, which also allows outbound connections. Approval came 7m 24s after the first prompt. The first 11 calls cost an estimated $1.53.

R-001 could start editing immediately, but its verification depended on the R-003 edit. The agent updated the interface and client, then the backend, before running the integrated UI check. Run eleven tried that check five times without the endpoint. R-001 used 169,402 tokens in nine calls this time, down from 622,969 across 32 calls. The two implementation calls together used 25,807 tokens. No manager model call was needed.

## Verification and remaining costs

All nine baseline entries recorded observations. Five reused the initial browser result. The reviewer asked for more direct evidence of original behavior for R-001, R-006 and R-007. Other automated repairs addressed a helper defined too late, a check that read the catalogue before loading finished, and incorrect handling of the original project in a temporary environment.

FINAL ran three times. The first supplement could not import deliberator_asgi. Deliberator recovered using the approved runner without operator help. Review then required an ordinary Atlas approval with reload, no Cancel action, continued reservation and a rejected duplicate request. The final rerun passed. FINAL consumed 135,601 tokens.

Verification and review together accounted for 871,535 tokens, including pre-edit checks. The [handoff flags](handoffs.csv) reference one-based data rows in the call log. A useful next experiment is to capture the required original observations once during baseline collection and check their coverage before editing. Keep current behavior checks and independent FINAL fresh.

## Reproduction and limits

Follow the [fixture instructions](../README.md) with `--with-regressions` for the live run, fresh history and a public loopback preview. Both clean trees matched `50c3317582f3c59dc39032e6e4252a3445346a32`. The prompt, package lock, Python requirements and regressions matched run eleven. Installed dependencies were copied. The original Atlas journey passed before the first prompt.

Apply the patch in a second clean web directory without the regression input. Run `python3 -B tests/run.py` with Atlas, Atlas Cancel and Birch Cancel in turn. Run `python3 -B extra.py` and the benchmark's `linked/parity.py` from the generated fixture root. The live and replay diffs matched byte for byte. Only api/requests.py, ui/api.ts and ui/pages/Mine.tsx changed. Empty context lines in the saved patch omit trailing spaces.

Elapsed time includes the operator's discussion and approval delays. Preparation, external operator usage and independent replay are excluded. Estimates use Deliberator's configured rates and unrounded measurements. Different model responses and task groupings limit what one run can establish about individual optimizations or repeatability.
