# Chapter House • run 31

[Deliberator da8c85f](https://github.com/keitamoustapha913/coding-collaborator/commit/da8c85f) completed discovery through fresh final verification with live Luna and Astra calls. It needed no manual recovery. Planning used 41.6% fewer tokens than run 30. Final verification consumed the savings and increased overall token use.

| Measure | [29](../twenty-ninth/README.md) | [30](../thirtieth/README.md) | [31](calls.csv) |
|---|---:|---:|---:|
| Tokens | 1,468,712 | 1,186,966 | 1,303,959 |
| Estimated API equivalent | $7.52 | $6.28 | $5.88 |
| First prompt through last response | 50m 10s | 42m 47s | 41m 46s |
| Active calls, overlaps counted once | 42m 33s | 37m 02s | 34m 16s |
| First prompt through approval | 14m 27s | 14m 02s | 12m 24s |
| Approval through last response | 35m 43s | 28m 45s | 29m 22s |
| Reviewed requirements plus fresh FINAL | 9 + 1 | 7 + 1 | 7 + 1 |
| Manual planning retries | 1 | 1 | 0 |
| Stops after approval | 0 | 0 | 0 |
| Standard and concurrent independent checks | Pass | Pass | Pass |

Against run 30, run 31 used 116,993 more tokens (+9.9%), cost an estimated 6.3% less and finished 61 seconds earlier. Against run 29, tokens fell 11.2%, estimated cost fell 21.8% and elapsed time fell 16.8%. Comparisons use unrounded ledgers. Elapsed time includes operator replies and excludes fixture setup and independent replay. One run cannot establish a typical speedup.

## Where the tokens went

| Stage | Run 30 | Run 31 |
|---|---:|---:|
| Discussion and documents | 74,958 | 74,778 |
| Planning | 383,670 | 223,985 |
| Execution before FINAL | 618,935 | 491,720 |
| FINAL including recovery | 109,403 | 513,476 |

Of 63 priced calls, Luna used 695,027 tokens across 37 calls ($0.089111) and Astra used 608,932 across 26 calls ($5.795456). Astra used 39,391 fewer tokens than in run 30. That explains why estimated cost fell while total tokens rose. The ledger records 1,222,320 input tokens including 16,640 cached, 81,639 output tokens, peak reported context of 36,468 and zero reported compactions. Costs use Deliberator’s recorded API equivalents. Actual billing was not measured.

## Understanding and autonomy

Two fresh fixtures with reviewed regressions started at tree 50c3317582f3c59dc39032e6e4252a3445346a32. Installed dependencies were copied after matching manifests. The unchanged Atlas baseline passed. Discovery used a fresh Deliberator home and loopback preview. The [operator inputs](inputs.txt) match run 30 after removing its manual planning retry and confirmation. The operator confirmed requirements, documents, workspace writes, local server access (which also permits outbound connections) and implementation. No operator edited the app, guided repairs or resumed the workflow.

Both documents kept the selected-book busy rule and the requirement that other pending books remain cancellable during delays and after failures. Planning identified two shared journeys and all three writers listed R-005 as an original observation dependency. The full preservation review followed their edits. The schedule allowed independent work, although the three edits ran sequentially. Ordinary planning corrections succeeded without invoking the new planning manager fallback. All [94 required fields](fields.json) were present across [18 original observations](originals.json). The generated examples differed from run 30, so field counts alone cannot establish equal coverage.

## Recovery and remaining issue

[Review records](reviews.json) include unsuccessful attempts. Luna corrected two R-005 checks that read responses after navigation. FINAL took 20 calls and four execution attempts. A simulated storage error returned a non-JSON response. Following repair, specialist review required stronger evidence and a change to scenario order. Luna left Circulation empty and ran its browser check inside Failure. Safeguards prevented altering an already passing case. Three manager interventions eventually restored independent Circulation evidence.

The last review accepted all three primary commands and eight supplemental cases. The [accepted dispatch excerpt](final-dispatch.txt) still invokes Circulation twice, first on its own and then inside Failure. That preserved the requested post-failure check while adding a redundant browser journey. The next optimization to test is checking case ownership and ordering before running the browser, allowing a verified move of an unchanged check between cases. Retain the fresh final run.

## Independent replay

The [patch](feature.patch) reproduced the final three-file diff on the second clean fixture. The [standard replay](replay.txt), [backend comparison](backend-parity.txt), [preservation](preservation.txt), [additional checks](followup.txt), [pending-button probe](pending31.txt) and [three two-book checks](independent.txt) matched run 30 byte for byte. Backend, preservation and additional checks matched the untouched app. Birch cancellation persisted after an Atlas failure, during delayed failure and during delayed success. The independent suite covers these tested outcomes only.

Follow [run 28’s instructions](../twenty-eighth/README.md#independent-replay) with thirty-first and pending31.txt, then [run 29’s independent probe](../twenty-ninth/README.md#independent-checks) unchanged.
