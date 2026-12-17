# Chapter House • run 27

[Deliberator ceae8c7](https://github.com/keitamoustapha913/coding-collaborator/commit/ceae8c74b2e57d78a2911c121cda159a0fb24e58) completed discovery, agreement, planning, implementation and fresh final verification with real Luna and Astra calls. **No manual retries or repairs were needed.** The operator provided the normal discovery answers, reviewed the agreement, granted workspace writes and local server access, and approved execution. Local server permission also allows outbound connections. The [inputs](inputs.txt) match run 26 with its planning retry and confirmation removed.

| Measure | [22](../twenty-second/README.md) | [23](../twenty-third/README.md) | [24](../twenty-fourth/README.md) | [25](../twenty-fifth/README.md) | [26](../twenty-sixth/README.md) | [27](calls.csv) |
|---|---:|---:|---:|---:|---:|---: |
| Reported tokens | 735,526 | 1,081,861 | 1,238,757 | ≥787,939 | 1,207,069 | 993,483 |
| Estimated API equivalent | $4.04 | $5.43 | $8.71 | ≥$4.89 | $5.19 | $5.14 |
| First prompt through last call | 24m 11s | 38m 53s | 40m 39s | 58m 42s | 33m 51s | 36m 09s |
| Active calls, overlaps counted once | 20m 26s | 32m 30s | 35m 26s | 54m 16s | 30m 57s | 30m 56s |
| First prompt to approval | 6m 39s | 9m 55s | 21m 19s | 42m 35s | 11m 33s | 11m 11s |
| Approval through last call | 17m 32s | 28m 58s | 19m 20s | 16m 07s | 22m 18s | 24m 58s |
| Priced / attempted calls | 43/43 | 56/56 | 64/64 | 40/42 | 78/78 | 53/53 |
| Peak reported context | 30,213 | 38,933 | 32,297 | 30,859 | 33,648 | 39,210 |
| Reported compactions | 0 | 0 | 0 | 0 | 0 | 0 |
| Reviewed requirements plus fresh FINAL | 8 + 1 | 7 + 1 | 8 + 1 | 7 + 1 | 11 + 1 | 7 + 1 |
| Stops after approval | 0 | 1 | 0 | 0 | 0 | 0 |
| Standard independent replay | Passed | Passed | Passed | Passed | Passed | Passed |

Compared with run 26, this saved 213,586 tokens (17.7%) and $0.051 in estimated API cost (1.0%). It took 2m 18s longer (6.8%). Time inside model calls was almost unchanged. The remaining elapsed time includes local checks, orchestration and operator response time. Time starts at the first prompt and ends at the last model response. Fixture preparation and independent replay are excluded. Run 25 has two unpriced calls. Run 22 remains the least expensive and fastest in this table.

## Where the savings went

| Stage | 26 tokens | 27 tokens | 26 estimated USD | 27 estimated USD |
|---|---:|---:|---:|---:|
| Discussion and documents | 55,365 | 55,085 | 0.491 | 0.499 |
| Planning including recovery | 202,870 | 162,322 | 1.189 | 1.657 |
| Analysis and edits | 103,650 | 53,396 | 0.011 | 0.006 |
| Verification, mapping and repair advice | 459,356 | 378,321 | 0.149 | 0.134 |
| Execution review | 339,993 | 303,009 | 2.957 | 2.491 |
| Manager | 45,835 | 41,350 | 0.392 | 0.353 |
| Execution subtotal including FINAL | 948,834 | 776,076 | 3.510 | 2.983 |
| FINAL alone, already included | 87,073 | 330,489 | 0.471 | 1.438 |

The [call ledger](calls.csv) records 918,153 input tokens, zero reported cached tokens and 75,330 output tokens. Costs use Deliberator's recorded API equivalents and exclude operator usage. Luna used 476,400 tokens over 30 calls ($0.066). Astra used 517,083 over 23 calls ($5.074). Luna accounted for 208,379 of the 213,586 tokens saved. Astra use fell by just 5,207 tokens, explaining the small cost change. Astra reviewed the plan three times, with a Luna replay selection repair and a second Astra draft.

Execution before FINAL dropped from 861,761 to 445,587 tokens. FINAL started 5m 12s earlier but took 11m 20s instead of 3m 50s. The [reviews](reviews.json) show four attempts. First the browser test waited for a history row on Catalogue, a problem previously fixed for R-003. The second passed its checks but ran the backend replay before the browser replay, contrary to the approved order. The third expected a mounted page to reflect another browser's approval automatically and missed a preservation sequence. The fourth passed the ordered commands and all five supplemental cases.

The manager intervened twice on R-004 to resolve invalid evidence references and once during FINAL to preserve working setup. Luna handled verification repairs. R-002 and R-003 shared one verifier call and received separate reviews. The [handoff flags](handoffs.csv) show no focused source review reuse. The grouped requirements and generated plans differed between runs, so these results cannot isolate the effect of any single change.

## Quality and repeatability

Both new fixtures started at tree `50c3317582f3c59dc39032e6e4252a3445346a32` with reviewed regressions, matching dependency manifests and copied installed packages. The original Atlas flow passed before discovery. Discovery identified seven interface files and eleven possible routes. Both documents mapped four screens. Seven requirements covered pending-only cancellation, history after reload, release and queue removal, owner-only updates and conflicts, existing journeys, the three-file scope and two-book verification.

All seven baseline records were observed. All [41 required fields](fields.json) were present in [six structured original readings](originals.json), compared with 80 fields in nine readings for run 26. The structured observations differ in breadth. The [unchanged independent checks](replay.txt) provide the common comparison. They cover normal borrowing, both cancellation journeys, retry, stale decisions, ownership, conflicts and out-of-range IDs.

The [patch](feature.patch) reproduced the final three-file diff on the second fixture. [Authorization and API results](backend-parity.txt), [preservation](preservation.txt) and [additional browser checks](followup.txt) matched the untouched app. [Birch stayed enabled](pending27.txt) while Atlas cancellation was outstanding. All five outputs matched run 26 byte for byte. The independent replay ran while internal verification finished. The final product diff was rechecked against the replayed patch after completion.

For another run, prioritize checking the order of final replays during planning, passing corrected browser navigation steps to FINAL and validating assertion references before regenerating a backend script. Keep the fresh integrated checks and independent verdicts.

Repeat the independent replay from a fresh prepared fixture with dependencies installed and `bench` set to the absolute path of benchmarks/journeys.
```bash
set -eu
d="$bench/twenty-seventh"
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
python3 -B pending.py | cmp - "$d/pending27.txt"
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
