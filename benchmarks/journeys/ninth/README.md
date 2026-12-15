# Chapter House • ninth live benchmark

Deliberator [a752382](https://github.com/keitamoustapha913/coding-collaborator/commit/a752382bab2938be431be694c9d564cc8bab704c) completed eight outcomes and the final journey in **23m 28s**. No operator input was required after plan approval. The [independent replay](replay.txt) passed and its output matched run eight byte for byte.

| Measure | [Sixth](../sixth/README.md) | [Seventh](../seventh/README.md) | [Eighth](../eighth/README.md) | [Ninth](calls.csv) |
|---|---:|---:|---:|---:|
| Tokens including cached input | 1,073,073 | 1,012,374 | ≥1,274,346 | 769,968 |
| Estimated API equivalent | $7.91 | $7.51 | ≥$9.30 | $4.47 |
| First prompt to completion | 28m 16s | 24m 41s | 36m 26s | 23m 28s |
| Active call time, overlaps counted once | 24m 26s | 21m 43s | 31m 35s | 19m 50s |
| Priced / attempted calls | 59/59 | 57/57 | 70/73 | 43/43 |
| Peak reported context | 28,443 | 26,178 | 30,323 | 27,185 |
| Reported compactions | 0 | 0 | 0 | 0 |
| Discussion through planning tokens | 444,447 | 320,873 | 120,486 | 165,128 |
| Execution tokens | 628,626 | 691,501 | ≥1,153,860 | 604,840 |
| Execution estimate | $3.99 | $4.68 | ≥$8.15 | $3.04 |
| Execution reviewer calls | 18 | 18 | 25 | 15 |
| Extra planning interventions | 2 | 1 | 0 | 0 |
| Stops after approval | 0 | 0 | 1 | 0 |
| Independent replay | Passed | Passed | Passed | Passed |

Compared with run eight, this run saved at least 504,378 tokens (39.6%) and approximately $4.83 (52.0%) in estimated cost. Three calls in run eight had no usage data. Wall time fell by about 13 minutes (35.6%). Against fully metered run seven, savings were 242,406 tokens (23.9%), $3.05 (40.6%) and 1m 13s (4.9%). Differences use unrounded estimates. These four runs share the same two regression examples.

## Agreement and work performed

The thirteen [operator inputs](inputs.txt) matched run eight through approval. Discovery, SPEC and BLUEPRINT retained cancellation by the owner of a pending request, history after reload, queue removal, release and rebooking, existing approval and authentication behavior, HTTP 409 conflicts, the three-file boundary and both books. The plan included the interrupted retry and out-of-range ID regressions. The reviewer requested two additional files and the planner revised R-005 and the browser plan. Normal approvals included workspace writes and local server access, which also allows outbound connections. Discussion through approval took 7m 40s and $1.43, up 44,642 tokens and 1m 15s over run eight.

All eight baseline entries had observations. Six shared one original Atlas browser journey. The backend and inventory checks ran separately. A later reviewer required an additional original-versus-edited comparison of the approved history and reserved catalogue. The two editing calls changed only api/requests.py, ui/api.ts and ui/pages/Mine.tsx. Execution took 15m 48s, including baseline checks.

## Where the savings appeared

- FINAL passed on its first attempt in about 98 seconds. Two calls used 43,641 tokens and $0.20, compared with 16 calls and 407,627 tokens in run eight. FINAL reran all three Chrome commands and fresh supplemental browser checks. It also drew on separate requirement evidence for backend conflicts and response timing. The two plans grouped checks differently.
- The manager directed one retry after a test read the empty screen before data finished loading. The backend edit reopened the UI check. The reviewer then sent a missing observation directly to the verifier, which patched the previous check and passed fresh review. That repair took 52 seconds and 21,832 tokens, close in time to the preceding generation at 52 seconds and 19,251 tokens.
- The [handoff flags](handoffs.csv) use one-based call numbers in the [call log](calls.csv). Ten reviews used a repeated-line dictionary, twelve used shared review data and one verifier received a repair template. Counts overlap. Eight of ten supplemental records contained the literal marker `[redacted]`, which prevents template reuse. The initial check used that literal in its own output filtering. Distinguishing a literal from an actual redaction could expand reuse without forwarding altered scripts.
- The 15 execution reviews consumed 307,851 tokens and $2.64. The two product edits consumed 25,466 tokens. These results describe one run. Task grouping, model choices and the number of retries varied, so the comparison cannot isolate savings from any one change.

## Independent replay and limits

Follow the [fixture instructions](../README.md) with `--with-regressions` for the live exercise. Both original Git trees were `50c3317582f3c59dc39032e6e4252a3445346a32`. The prompt, package lock, Python requirements and regression input matched run eight. Installed dependencies were copied. Deliberator used fresh history and a public loopback preview. The original Atlas CLI passed before the live run.

For replay, apply [the generated patch](feature.patch) to a second original fixture without the regression input. From web run `python3 -B tests/run.py` with Atlas, Atlas Cancel and Birch Cancel in turn. From the fixture root run `python3 -B extra.py` and `python3 -B "$d/linked/parity.py"`. All exited zero, including delayed retry, stale decisions, separate histories, ownership and both out-of-range IDs. Git whitespace checks passed and the resulting diff matched the live diff byte for byte. The saved patch suppresses trailing spaces on empty context lines.

Offsets start at the first input recorded to the second. Elapsed time includes discussion and approval delays. Costs use Deliberator's configured rates and exclude the operator, fixture preparation and replay. They are estimates, not billing records. Autonomy is measured from approval to completion on this fixture.
