# Chapter House • run 24

[Deliberator e105022](https://github.com/keitamoustapha913/coding-collaborator/commit/e1050226b10c7ee382df4063eacc4b4804ab9186) completed eight requirements and a fresh FINAL review without help after approval. **Planning needed three extra operator interventions.** Execution recovered from run 23 and the complete session became more expensive.

| Measure | [22](../twenty-second/README.md) | [23](../twenty-third/README.md) | [24](calls.csv) |
|---|---:|---:|---:|
| Reported tokens | 735,526 | 1,081,861 | 1,238,757 |
| Estimated API equivalent | $4.04 | $5.43 | $8.71 |
| First prompt through last call | 24m 11s | 38m 53s | 40m 39s |
| Active calls, overlaps counted once | 20m 26s | 32m 30s | 35m 26s |
| First prompt to approval | 6m 39s | 9m 55s | 21m 19s |
| Approval through last call | 17m 32s | 28m 58s | 19m 20s |
| Priced / attempted calls | 43/43 | 56/56 | 64/64 |
| Peak reported context | 30,213 | 38,933 | 32,297 |
| Reported compactions | 0 | 0 | 0 |
| Reviewed requirements plus fresh FINAL | 8 + 1 | 7 + 1 | 8 + 1 |
| Stops after approval | 0 | 1 | 0 |
| Standard independent replay | Passed | Passed | Passed |

Compared with run 23, execution saved **221,935 tokens (26.4%), $0.61 (19.1%) and 9m 38s (33.3%)**. Discussion through approval took 11m 24s longer and used 378,831 additional tokens. Overall usage rose by 156,896 tokens (14.5%), $3.27 (60.3%) and 1m 46s (4.5%). Differences use unrounded costs. Against run 22, execution used 0.2% more tokens, cost 11.3% less and took 1m 48s longer. Run 22 remains the most efficient complete session of these three.

## What changed

| Stage | 22 tokens | 23 tokens | 24 tokens | 24 USD |
|---|---:|---:|---:|---:|
| Discussion and documents | 54,910 | 53,615 | 54,685 | 0.494 |
| Planning, including recovery | 62,778 | 187,136 | 564,897 | 5.621 |
| Analysis and edits | 63,025 | 52,323 | 53,527 | 0.005 |
| Verification including baselines and mapping | 253,973 | 421,384 | 275,100 | 0.042 |
| Execution review | 300,840 | 301,830 | 267,113 | 2.346 |
| Manager | 0 | 59,390 | 23,435 | 0.201 |
| Clarification after approval | 0 | 6,183 | 0 | 0 |
| Execution subtotal including FINAL | 617,838 | 841,110 | 619,175 | 2.594 |
| FINAL alone, already included | 188,088 | 107,830 | 94,634 | 0.511 |

**Discovery through planning.** Discovery identified seven interface files and eleven possible routes. Both documents mapped four screens. The [operator inputs](inputs.txt) reproduce run 22 with six extra lines, one instruction and confirmation per planning stop. At the first two stops, FINAL's list of setup helpers failed validation. I retried, then clarified how to name the existing runner helpers. At the third stop, I resumed with the reviewer's correction to check the settled librarian queue for Birch as well as Atlas. Requirements, file scope and approved permissions stayed the same. Nine planner calls and eleven plan reviews consumed 536,593 tokens. Discussion through approval accounted for 70.2% of estimated session cost.

**Original observations.** Two Luna calls used 26,608 tokens. All [24 planned fields](fields.json) were present in [three saved observations](originals.json) on the first attempt. The approval and sign-out requirement passed its first review. Calls tagged exactly R-006 used 43,994 tokens versus 371,452 in run 23. The plans asked for different observations. This comparison alone cannot establish that the new validation would have caught every omission.

**Repairs.** Luna corrected the sign-in selector and missing librarian context on R-001. Two manager calls on R-005 resolved invalid links from planned checks to backend assertions. The second direction asked for seven distinct boundary checks. R-008 needed to reopen My requests after reload. The [review records](reviews.json) show four failed executions followed by successful review. No operator edited code, modified session state or supplied repair instructions after approval. No [handoff](handoffs.csv) recorded priorSourceReview, so the savings from reusing confirmed review findings remain unmeasured.

**Final verification.** The first supplement waited for an unnecessary catalogue reload and treated a JSON value as a function. Luna Medium corrected the checks in 12.3 seconds. Fresh verification passed three CLI journeys, eight supplemental cases, 24 independent backend comparisons and the file audit. This plan ran backend checks inside FINAL instead of replaying a separate component.

**Measurement.** The [ledger](calls.csv) contains 1,145,597 input tokens including 11,648 cached, plus 93,160 output tokens. Luna handled 27 calls and 373,246 tokens for an estimated $0.052. Astra handled 37 calls and 865,511 tokens for $8.657. All verifier calls used Luna. The recorded 2026-12-13 rate estimates can differ from actual billing. Timing includes operator response delays and excludes fixture setup and independent replay. Operator model usage is excluded.

## Independent checks

Both clean copies started at Git tree `50c3317582f3c59dc39032e6e4252a3445346a32`. The [live fixture procedure](../README.md) used `--with-regressions`, fresh session storage, the public loopback preview, matched dependency files and copied installed packages. The original Atlas journey passed before the prompt. Agents received no prior patch, state or results. Approved access was workspace writes and local server access, which also allows outbound connections.

The [patch](feature.patch) reproduced the final diff in exactly three files. The [standard replay](replay.txt), [backend checks](backend-parity.txt), [preservation checks](preservation.txt) and [additional Chrome observations](followup.txt) matched runs 22 and 23 byte for byte. The latter three matched the unmodified copy too. The [two-book check](pending24.txt) again showed Birch disabled while Atlas cancellation was outstanding and enabled afterward.

The next optimization to test is repairing invalid setup references and incomplete acceptance rows within the saved plan. Preserve the agreed requirements and independently recheck the corrected rows and their dependencies before approval.


To repeat on a fresh fixture with dependencies installed, set `bench` to the absolute path of `benchmarks/journeys` and run from the generated directory.
```bash
set -eu
d="$bench/twenty-fourth"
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
python3 -B pending.py | cmp - "$d/pending24.txt"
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
