# Chapter House • run 28

[Deliberator 135efdd](https://github.com/keitamoustapha913/coding-collaborator/commit/135efdd2dfea23c75db03a5235d085d58d02c5d0) finished all seven requirements and fresh final verification with **no manual retries or repairs**. The [operator inputs](inputs.txt) match run 27 byte for byte, including discovery, confirmation, workspace and server permissions, and approval. The standard independent replay passed. The separate two-book check found a usability difference.

| Measure | [22](../twenty-second/README.md) | [23](../twenty-third/README.md) | [24](../twenty-fourth/README.md) | [25](../twenty-fifth/README.md) | [26](../twenty-sixth/README.md) | [27](../twenty-seventh/README.md) | [28](calls.csv) |
|---|---:|---:|---:|---:|---:|---:|---:|
| Reported tokens | 735,526 | 1,081,861 | 1,238,757 | ≥787,939 | 1,207,069 | 993,483 | 752,371 |
| Estimated API equivalent | $4.04 | $5.43 | $8.71 | ≥$4.89 | $5.19 | $5.14 | $3.64 |
| First prompt through last call | 24m 11s | 38m 53s | 40m 39s | 58m 42s | 33m 51s | 36m 09s | 30m 25s |
| Active calls, overlaps counted once | 20m 26s | 32m 30s | 35m 26s | 54m 16s | 30m 57s | 30m 56s | 25m 00s |
| First prompt to approval | 6m 39s | 9m 55s | 21m 19s | 42m 35s | 11m 33s | 11m 11s | 8m 01s |
| Approval through last call | 17m 32s | 28m 58s | 19m 20s | 16m 07s | 22m 18s | 24m 58s | 22m 24s |
| Priced / attempted calls | 43/43 | 56/56 | 64/64 | 40/42 | 78/78 | 53/53 | 42/42 |
| Peak reported context | 30,213 | 38,933 | 32,297 | 30,859 | 33,648 | 39,210 | 29,863 |
| Reported compactions | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Reviewed requirements plus fresh FINAL | 8 + 1 | 7 + 1 | 8 + 1 | 7 + 1 | 11 + 1 | 7 + 1 | 7 + 1 |
| Stops after approval | 0 | 1 | 0 | 0 | 0 | 0 | 0 |
| Standard independent replay | Passed | Passed | Passed | Passed | Passed | Passed | Passed |

Compared with run 27, run 28 saved 241,112 tokens (24.3%), $1.495 in estimated API cost (29.1%) and 5m 44s (15.9%). Compared with run 26 it used 37.7% fewer tokens, cost 29.8% less and finished 3m 26s earlier. Run 22 was still faster and used 16,845 fewer tokens. Run 28 has the lowest recorded cost in this table. Run 25 has two unpriced calls.

## Where the savings came from

| Stage | 27 tokens | 28 tokens | 27 estimated USD | 28 estimated USD |
|---|---:|---:|---:|---:|
| Conversation and documents | 55,085 | 53,797 | 0.499 | 0.450 |
| Planning including recovery | 162,322 | 114,117 | 1.657 | 0.912 |
| Analysis and edits | 53,396 | 50,191 | 0.006 | 0.006 |
| Verification, mapping and repair advice | 378,321 | 258,838 | 0.134 | 0.042 |
| Execution review | 303,009 | 258,644 | 2.491 | 2.094 |
| Manager | 41,350 | 16,784 | 0.353 | 0.140 |
| Execution subtotal including FINAL | 776,076 | 584,457 | 2.983 | 2.282 |
| FINAL alone, already included | 330,489 | 99,833 | 1.438 | 0.485 |

FINAL took two attempts and five calls over 4m 20s, compared with four attempts and thirteen calls over 11m 20s. It accounts for 230,656 of the 241,112 net tokens saved. Execution before FINAL grew from 445,587 to 484,624 tokens. The first FINAL call began about 1m 16s later than in run 27. Planning reached approval 3m 10s earlier.

The [ledger](calls.csv) records 689,236 input tokens, zero reported cached tokens and 63,135 output tokens. Luna used 377,266 tokens over 25 calls ($0.055628). Astra used 375,105 tokens over 17 calls ($3.589032). Estimates use Deliberator’s recorded API equivalents. Time runs from the first prompt through the last model response, including operator delays. Active time counts overlapping calls once. Fixture preparation and independent testing are outside the measured workflow.

## What happened

Both fresh projects started at tree `50c3317582f3c59dc39032e6e4252a3445346a32` with reviewed regressions, matching dependency manifests and copied installed packages. The original Atlas flow passed. The public loopback preview served discovery only. Local server access also enables outbound connections. Discovery identified seven interface files and eleven possible routes. The specification and blueprint covered four screens, cancellation eligibility, retained history, queue removal and rebooking, ownership and conflicts, normal journeys, three-file scope, and verification with Atlas and Birch.

Astra requested a planning correction. Luna revised R-001 and shared decisions before another independent review. The backend passed its first check. The manager intervened once when R-007’s verification repair failed the case boundary safeguard. Luna recovered without an operator retry. See the [review history](reviews.json) and [handoff flags](handoffs.csv).

Three browser checks initially read the author instead of the availability label. R-001 ran Atlas Cancel before normal Atlas, while R-002 reversed that order. A read-only check of the saved records found that the correction-sharing rule excludes R-001 for R-002 because it requires the same command sequence. R-002’s correction qualified for FINAL, but the selector error recurred. The handoff flags do not establish which hint text the model used.

Both FINAL attempts executed the three Chrome commands and the fresh independent R-004 backend replay. The second passed all four supplemental cases. This plan selected only R-004 for automatic replay. It did not exercise the two-component ordering failure from run 27. The ledger contains no focused source review reuse or correction delta flags. The measured savings cannot be attributed to each change separately.

## Verification quality

All seven baseline records were observed. All [12 required fields](fields.json) appeared in [four structured readings](originals.json). Those readings repeat two sets of values for empty and approved history. Run 27 captured 41 fields across six readings, including navigation, login failures and sign-out. The narrower original comparison limits claims of equivalent coverage.

The [patch](feature.patch) reproduced the final diff in exactly the approved three files. The [standard replay](replay.txt), [API comparison](backend-parity.txt), [preservation checks](preservation.txt) and [additional Chrome observations](followup.txt) matched run 27 byte for byte. API, preservation and additional browser results also matched the untouched copy. The independent replay ran on a second fixture during execution. After completion the final product diff still matched the replayed patch exactly.

**Two-book difference.** In [three repeated probes](pending28.txt), Birch’s Cancel button was disabled while Atlas cancellation was outstanding, then enabled after it settled. [Run 27](../twenty-seventh/pending27.txt) kept Birch enabled throughout. The blueprint proposed disabling the selected button. The implementation uses one busy flag across all rows. Acceptance checked the selected button only, so the broader effect did not block internal approval. The original request did not explicitly require simultaneous cancellation. The benchmark preserves the delivered patch unchanged.

A future plan should clarify whether other rows stay usable while one request is outstanding and check the agreed behaviour. Separate reusable selector advice from strict execution-order rules and track which hints reach the verifier.

## Independent replay

From a fresh prepared fixture with dependencies installed, set `bench` to the absolute path of benchmarks/journeys.
```bash
set -eu
d="$bench/twenty-eighth"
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
python3 -B pending.py | cmp - "$d/pending28.txt"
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
