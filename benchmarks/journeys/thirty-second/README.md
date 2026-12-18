# Chapter House • run 32

[Deliberator 16fdd6a](https://github.com/keitamoustapha913/coding-collaborator/commit/16fdd6a) completed discovery through fresh final verification with live Luna and Astra calls. Final verification saved 410,505 tokens against run 31. Earlier work used 411,195 more. The net increase was 690 tokens (+0.05%), $0.179 estimated (+3.0%) and 5m 49s (+13.9%).

| Measure | [30](../thirtieth/README.md) | [31](../thirty-first/README.md) | [32](calls.csv) |
|---|---:|---:|---:|
| Tokens | 1,186,966 | 1,303,959 | 1,304,649 |
| Estimated API equivalent | $6.28 | $5.88 | $6.06 |
| First prompt through last response | 42m 47s | 41m 46s | 47m 35s |
| Active calls, overlaps counted once | 37m 02s | 34m 16s | 40m 02s |
| First prompt through approval | 14m 02s | 12m 24s | 15m 00s |
| Approval through last response | 28m 45s | 29m 22s | 32m 35s |
| Priced calls | 61 | 63 | 72 |
| Manual planning retries | 1 | 0 | 0 |
| Stops after approval | 0 | 0 | 0 |
| Reviewed requirements plus fresh FINAL | 7 + 1 | 7 + 1 | 7 + 1 |
| Standard and concurrent independent checks | Pass | Pass | Pass |

The timer includes operator responses and excludes fixture setup and independent replay. Deltas use unrounded ledgers. Run 32 used 9.9% more tokens than run 30 and took 11.2% longer at 3.4% lower estimated cost. Costs use the recorded API equivalents. Actual billed amounts were not measured.

## What changed

| Stage | Run 31 tokens | Run 32 tokens | Difference |
|---|---:|---:|---:|
| Discovery, discussion and documents | 74,778 | 73,770 | −1,008 |
| Planning | 223,985 | 258,702 | +34,717 |
| Execution before FINAL | 491,720 | 869,206 | +377,486 |
| FINAL including corrections | 513,476 | 102,971 | −410,505 |

The [call ledger](calls.csv) records 1,211,608 input tokens including 3,840 cached and 93,041 output tokens. Peak reported context was 41,295 with zero reported compactions. Luna used 690,239 tokens in 45 calls ($0.092699) and Astra used 614,410 in 27 calls ($5.970960).

FINAL took four calls, $0.588 and 5m 30s from its first call to its last response. Run 31 took 20 calls, $2.035 and 9m 55s. That is a 79.9% reduction in tokens, 71.1% lower estimated cost and 44.6% less elapsed time. The generated plans and test mixes differed. A single run cannot isolate the effect of the code changes.

Astra rejected a passing final check because the API proved that Atlas disappeared but the screen only proved Birch was present. Luna added exact rendered queue comparisons at three points. After fresh execution, Astra carried forward one confirmed primary finding and approved the corrections. The second review still used 32,208 tokens versus 31,125 for the first. Fewer review cycles explain much of the reduction. This run does not demonstrate cheaper individual reviews or exercise the exact misplaced-call repair from run 31.

## Where earlier work grew

The [recovery log](recovery.txt), [handoffs](handoffs.csv) and [reviews](reviews.json) identify several sources of repeated work.

- Mapping backend assertions to requirement IDs used six mapping calls (52,926 tokens) and two manager calls (22,174 tokens). A client edit later reopened backend verification.
- The TypeScript compiler pointed to Mine.tsx while the active task owned ui/api.ts. After two failed checks the manager routed the correction to the UI owner.
- One check expected an empty queue while Birch was still pending. Two others assumed reloading went directly to My requests, although it opens Catalogue. For those two reload errors, diagnosis and repair calls 62, 64, 65 and 66 used 75,919 tokens and approximately $0.445. This excludes the subsequent approval reviews. Their combined call duration was 79 seconds, with some overlap.
- Luna received case-specific repair instructions on calls 57, 64 and 66. The final review used a prior confirmed finding on call 72.

The most useful next experiments are routing compiler errors directly to the owning task, validating assertion references before asking for another complete map, and sharing observed navigation behavior across checks for the same app revision.

## Controls and independent checks

Two clean fixtures with reviewed regressions started at tree 50c3317582f3c59dc39032e6e4252a3445346a32. Installed dependencies were copied after manifest comparison. The untouched Atlas baseline passed. Discovery used a loopback preview and a fresh Deliberator home. All 15 [operator inputs](inputs.txt) matched run 31, including permissions for workspace writes and local server access, which also allows outbound connections. The operator confirmed scope, documents, access and launch. No manual corrections, retries or restarts were needed.

Both documents preserved ownership rules and the ability to cancel another book during a delay or after a failure. One missing original was retried. All [125 required values](fields.json) were captured across [20 observations](originals.json). Run 31 had 94 values across 18 observations. Counts alone do not measure quality.

The [patch](feature.patch) reproduced the final three-file diff on the second clean fixture. The [standard replay](replay.txt), [backend comparison](backend-parity.txt), [preservation](preservation.txt), [additional checks](followup.txt), [pending-button probe](pending32.txt) and [three two-book checks](independent.txt) matched run 31 byte for byte. Backend, preservation and additional checks matched the untouched app. Follow [run 28’s instructions](../twenty-eighth/README.md#independent-replay) with thirty-second and pending32.txt, then [run 29’s independent probe](../twenty-ninth/README.md#independent-checks).

Run 32 used ten supplemental FINAL cases and checked the backend separately under R-003. As an additional comparison outside the timed run, I executed run 31’s eight corrected supplemental cases with a single circulation dispatch on the patched copy. [Four passed initially](previous-exact.txt), including the storage failure and rollback test. Four expected “Could not cancel Atlas.” The new UI displays “Could not cancel request.” within the affected row. The agreed specification left exact wording open. I changed only that expected string in the independent test copy, retaining the row-specific alert assertion. [All eight then passed](previous-wording.txt). The application diff remained unchanged. This additional comparison used the locally retained prior script.
