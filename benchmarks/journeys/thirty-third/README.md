# Chapter House • run 33

[Deliberator 1f08e62](https://github.com/keitamoustapha913/coding-collaborator/commit/1f08e62) completed the seven requirements and fresh final verification with live Astra and Luna agents. Independent functional results matched run 32. Efficiency and autonomy regressed.

| Measure | [30](../thirtieth/README.md) | [31](../thirty-first/README.md) | [32](../thirty-second/README.md) | [33](calls.csv) |
|---|---:|---:|---:|---:|
| Tokens | 1,186,966 | 1,303,959 | 1,304,649 | 2,232,301 |
| Estimated API equivalent | $6.28 | $5.88 | $6.06 | $11.21 |
| First prompt through last response | 42m 47s | 41m 46s | 47m 35s | 70m 58s |
| Active calls, overlaps counted once | 37m 02s | 34m 16s | 40m 02s | 62m 18s |
| First prompt through approval | 14m 02s | 12m 24s | 15m 00s | 33m 35s |
| Approval through last response | 28m 45s | 29m 22s | 32m 35s | 37m 23s |
| Priced calls | 61 | 63 | 72 | 102 |
| Planning interventions beyond routine approvals | 1 | 0 | 0 | 3 |
| Stops after approval | 0 | 0 | 0 | 2 |
| Reviewed requirements plus fresh FINAL | 7 + 1 | 7 + 1 | 7 + 1 | 7 + 1 |
| Standard and concurrent independent checks | Pass | Pass | Pass | Pass |

Against run 32, this took 927,652 more tokens (+71.1%), $5.15 more (+84.9%) and 23m 23s longer (+49.1%). Timing includes operator responses and excludes fixture setup and independent replay. Costs use unrounded Deliberator estimates for recorded calls, excluding the operator. Actual billing was not measured.

## Where the increase came from

| Stage | Run 32 tokens | Run 33 tokens | Change |
|---|---:|---:|---:|
| Discovery, discussion and documents | 73,770 | 74,862 | +1,092 |
| Planning | 258,702 | 1,026,054 | +767,352 |
| Execution before FINAL | 869,206 | 925,193 | +55,987 |
| FINAL including corrections | 102,971 | 206,192 | +103,221 |

Planning accounts for 82.7% of the increase. The [operator inputs](inputs.txt) match run 32 through the first planning request. The [recovery log](recovery.txt) records two planning retries, first for R-007's browser suite and then for shared decision validation. A third intervention explicitly authorized supplemental Chrome checks and clarified the revised plan. The planner used 647,662 tokens across 26 calls and plan review used 319,511 across ten. Discovery and document costs were comparatively stable in tokens.

After approval, two manual resumes were needed before editing. R-007 requested all indexed paths and source hashes in a 1,600-character reading. Listing all 19 paths and hexadecimal SHA-256 values as compact JSON arrays requires 1,620 characters. The rejected payloads were not retained, so their exact cause is uncertain. The successful reading used 1,240 characters with Base64 hashes. All 19 matched the untouched copy. All [125 required fields](fields.json) were present across [15 original readings](originals.json). The manager then resolved a redundant authorization concern automatically. No operator edited the code or tests or supplied results.

## Verification

The [behaviour map](BEHAVIOUR.md) included both reload examples and the common startup sequence. The two failures from run 32 did not recur. Parallel verification reused browser observations. No live peer warning was logged. This run cannot establish the effect of steering or isolate the map's savings from changes in the generated plans.

The [reviews](reviews.json) show four failed executions. R-002 missed intermediate observations during overlapping cancellations, R-005 failed at Node startup, and R-007 had several supplemental test defects including mismatched hash encodings. FINAL used Ben's stale catalogue. Selecting the already active view did not reload its contents. After a successful rerun the reviewer requested further storage and screen comparisons. The third final attempt passed review, with the backend component run afresh. No additional product edits were needed. See [handoffs](handoffs.csv) and [call timings](calls.csv).

Execution used 1,131,385 tokens (+16.4% versus run 32) and $4.93. Verifiers used 503,099 tokens ($0.077) and reviewers 527,624 ($4.577). Across the whole run Astra used 1,118,519 tokens in 43 calls ($11.062) and Luna 1,113,782 in 59 ($0.150). Total input was 2,062,955 including 29,568 cached, with 169,346 output. Peak reported context was 45,327 and no compactions were reported.

## Independent replay

Two clean fixtures with reviewed regressions started at Git tree 50c3317582f3c59dc39032e6e4252a3445346a32. Installed dependencies were copied with matching manifests. The run used fresh Deliberator state, a public loopback preview, disposable private test accounts, workspace writes and local server permission, which also allows outbound connections. The three-file [patch](feature.patch.gz) reproduced the final diff byte for byte. Git flagged [one trailing space](format.txt) in ui/api.ts line 12. The archived patch preserves it. Formatting diagnostics are separate from functional output.

The untouched Atlas baseline passed. The [standard replay](replay.txt), [backend](backend-parity.txt), [preservation](preservation.txt), [follow-up](followup.txt), [button state](pending33.txt) and [three concurrent scenarios](independent.txt) matched run 32 byte for byte. Backend, preservation and follow-up also matched the untouched app. The independent probes ran on the second fixture during FINAL and the final diff was compared again after completion.

Follow [run 28's replay instructions](../twenty-eighth/README.md#independent-replay) with thirty-third and pending33.txt, using the following pipeline to apply the compressed patch from the fixture directory. Expect the formatting warning. Repeat [run 29's concurrent checks](../twenty-ninth/README.md#independent-checks) in all three modes.

```bash
gzip -dc "$bench/thirty-third/feature.patch.gz" | git -C web apply -
```
