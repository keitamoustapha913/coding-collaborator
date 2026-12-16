# Chapter House • run 23

[Deliberator 795f2df](https://github.com/keitamoustapha913/coding-collaborator/commit/795f2df3a57c3d2f96b57c99161b0b6fa717d81d) completed seven requirements and fresh FINAL review with **one operator intervention after approval**. Against run 22 the session used 346,335 more tokens (+47.1%), cost an estimated $1.39 more (+34.4%) and took 14m 42s longer (+60.8%). The independent replay matched. The improvement in FINAL did not offset planning and repeated repair work.

| Measure | [18](../eighteenth/README.md) | [19](../nineteenth/README.md) | [20](../twentieth/README.md) | [21](../twenty-first/README.md) | [22](../twenty-second/README.md) | [23](calls.csv) |
|---|---:|---:|---:|---:|---:|---:|
| Reported tokens | 748,569 | ≥928,370 | 818,929 | 1,076,975 | 735,526 | 1,081,861 |
| Estimated API equivalent | $4.33 | ≥$6.02 | $4.77 | $6.55 | $4.04 | $5.43 |
| First prompt through last call | 20m 01s | 33m 49s | 24m 14s | 36m 49s | 24m 11s | 38m 53s |
| Active calls, overlaps counted once | 17m 03s | 29m 46s | 20m 47s | 31m 43s | 20m 26s | 32m 30s |
| First prompt to approval | 7m 31s | 14m 28s | 7m 40s | 10m 35s | 6m 39s | 9m 55s |
| Approval through last call | 12m 30s | 19m 21s | 16m 34s | 26m 14s | 17m 32s | 28m 58s |
| Priced / attempted calls | 43/43 | 49/50 | 45/45 | 53/53 | 43/43 | 56/56 |
| Peak reported context | 28,734 | 30,390 | 27,976 | 34,052 | 30,213 | 38,933 |
| Reported compactions | 0 | 0 | 0 | 0 | 0 | 0 |
| Reviewed requirements plus fresh FINAL | 9 + 1 | 6 + 1 | 8 + 1 | 7 + 1 | 8 + 1 | 7 + 1 |
| Stops after approval | 0 | 0 | 0 | 0 | 0 | 1 |
| Standard independent replay | Passed | Passed | Passed | Passed | Passed | Passed |

Elapsed time includes responses to prompts and excludes fixture setup and separate auditing. The independent replay ran during FINAL and may have competed for local resources. Usage covers Deliberator calls only. Estimates use the recorded 2026-12-13 rates and can differ from billing. Run 19 lacks usage for one timeout. Different plans group the same feature differently. One run cannot isolate the effect of code changes from model variation.

## What took the time

| Stage | 22 tokens | 23 tokens | 22 USD | 23 USD |
|---|---:|---:|---:|---:|
| Discussion and documents | 54,910 | 53,615 | 0.496 | 0.447 |
| Planning and review before approval | 62,778 | 187,136 | 0.625 | 1.780 |
| Analysis and edits | 63,025 | 52,323 | 0.007 | 0.006 |
| Verification including baselines and mapping | 253,973 | 421,384 | 0.472 | 0.065 |
| Execution review | 300,840 | 301,830 | 2.445 | 2.618 |
| Manager | 0 | 59,390 | 0 | 0.518 |
| Clarification after approval | 0 | 6,183 | 0 | 0.001 |
| Execution subtotal including FINAL | 617,838 | 841,110 | 2.923 | 3.208 |
| FINAL alone, already included | 188,088 | 107,830 | 1.230 | 0.640 |

- **Understanding.** The first 13 [inputs](inputs.txt) matched run 22 exactly. Discovery identified seven interface files and eleven possible routes. Both documents mapped four screens. Plan review requested two revisions and a correction for incomplete acceptance entries. The approved plan included 20 boundary examples across seven requirements and two in FINAL, plus both regressions. Counts include related examples across tasks.
- **Before editing.** Three Luna calls used 39,319 tokens. A targeted retry recovered the missing queue observation. The [four saved readings](originals.json) still omitted some facts needed to compare approval and sign-out. Recording a result under an example key did not guarantee completeness.
- **Repairs.** The first UI check covered approved requests on its first attempt. Luna automatically fixed a queue test that expected only Atlas when Birch was pending too. R-006 passed its tests but review found missing original approval status, sign-out JSON and request ID relationships. Four rounds of two repair calls each ended with the guard rejecting changes to the existing runner setup. Three manager retries failed to resolve the conflict. The controller reached the escalation limit after call 47 at 30m 53s, with 896,282 tokens and $4.458 spent. Six requirements had passed.
- **Operator assistance.** I used the normal resolution prompt and confirmed it. The instruction was to wrap the unchanged setup in one helper and run it against both current and hash-checked original sources. No grants, checks, product files or controller state were changed by the operator. Luna wrote the repair and independent review confirmed matching responses, IDs and session behavior. Calls 48–56, including FINAL, added 185,579 tokens and $0.976. Calls tagged exactly R-006 across the whole run used 371,452 tokens, including 237,494 for Luna verification. The manager supplied guidance. There was no separate repairAdvice call.
- **FINAL.** A supplemental browser check waited for automatic changes to a page open in another session. Astra explained that the member must refresh after librarian approval. Luna Medium corrected the check in 7.8 seconds. The controller ran the reviewed R-004 backend component afresh on both attempts. The second review passed all three primary journeys, six Chrome supplements, the backend checks and file audit. FINAL used 42.7% fewer tokens and cost 48.0% less than run 22. See the [review records](reviews.json) and [handoff indicators](handoffs.csv). Indicators show selected field names, without proving execution.
- **Model mix.** The [ledger](calls.csv) records 995,866 input tokens including 13,952 cached, plus 85,995 output. Luna used 507,095 tokens in 30 calls ($0.0743). Astra used 574,766 in 26 calls ($5.3598). All verifier calls went to Luna. Independent execution review alone cost $2.618.

The first improvement to test is checking each required baseline field before editing. When the same setup guard repeatedly rejects a proposed change, return the specific changed statements and suggest reusing one setup helper before another full rewrite. Retain the independent comparison and fresh final replay.

## Independent quality checks

Both fixtures started at Git tree `50c3317582f3c59dc39032e6e4252a3445346a32`. The [live fixture procedure](../README.md) used `--with-regressions`, a fresh Deliberator home, matching dependency files and copied installed packages. The original Atlas journey passed before the prompt. Agents received no prior patch, state or results. Approved access was workspace writes and local server access, which also allows outbound connections.

The [patch](feature.patch) reproduced the final three-file diff on the second copy. The [standard replay](replay.txt), [API checks](backend-parity.txt), [preservation checks](preservation.txt) and [additional Chrome observations](followup.txt) matched run 22 byte for byte. The latter three matched the unmodified copy too. The [two-book check](pending23.txt) again showed Birch disabled while Atlas cancellation was outstanding and enabled afterward. This remains a usability limitation. Run 21 allowed the second action.

To repeat on a fresh fixture with dependencies installed, set `bench` to the absolute path of `benchmarks/journeys` and run from the generated directory.
```bash
set -eu
d="$bench/twenty-third"
checks() {
  python3 -B "$bench/sixteenth/compare.py" >"$1-api.txt"
  python3 -B "$bench/seventeenth/preserve.py" >"$1-ui.txt"
  python3 -B "$bench/twenty-first/followup.py" >"$1-followup.txt"
}
checks before
git -C web apply "$d/feature.patch"
checks after
for check in api ui followup; do cmp "before-$check.txt" "after-$check.txt"; done
cp "$bench/nineteenth/pending.mjs" .
sed 's/extra.mjs/pending.mjs/' extra.py >pending.py
python3 -B pending.py | cmp - "$d/pending23.txt"
git -C web diff --check
(
  cd web
  python3 -B tests/run.py Atlas
  python3 -B tests/run.py Atlas Cancel
  python3 -B tests/run.py Birch Cancel
  cd ..
  python3 -B extra.py
  python3 -B "$bench/linked/parity.py"
  git -C web status --short --untracked-files=no
) >observed.txt
cmp observed.txt "$d/replay.txt"
```
