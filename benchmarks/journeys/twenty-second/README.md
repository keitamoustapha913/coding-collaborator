# Chapter House • run 22

[Deliberator 4a9aa03](https://github.com/keitamoustapha913/coding-collaborator/commit/4a9aa03b511017dc4675147bd8cc563d2bb19b52) completed the eight requirements and fresh final review without help after approval. Relative to run 21 it used **341,449 fewer tokens (31.7%)**, reduced estimated cost by **$2.51 (38.3%)** and finished **12m 38s sooner (34.3%)**. One additional two-book check found a usability difference.

| Measure | [18](../eighteenth/README.md) | [19](../nineteenth/README.md) | [20](../twentieth/README.md) | [21](../twenty-first/README.md) | [22](calls.csv) |
|---|---:|---:|---:|---:|---:|
| Reported tokens | 748,569 | ≥928,370 | 818,929 | 1,076,975 | 735,526 |
| Estimated API equivalent | $4.33 | ≥$6.02 | $4.77 | $6.55 | $4.04 |
| First prompt through last call | 20m 01s | 33m 49s | 24m 14s | 36m 49s | 24m 11s |
| Active calls, overlaps counted once | 17m 03s | 29m 46s | 20m 47s | 31m 43s | 20m 26s |
| First prompt to approval | 7m 31s | 14m 28s | 7m 40s | 10m 35s | 6m 39s |
| Approval through last call | 12m 30s | 19m 21s | 16m 34s | 26m 14s | 17m 32s |
| Priced / attempted calls | 43/43 | 49/50 | 45/45 | 53/53 | 43/43 |
| Peak reported context | 28,734 | 30,390 | 27,976 | 34,052 | 30,213 |
| Reported compactions | 0 | 0 | 0 | 0 | 0 |
| Reviewed requirements plus fresh FINAL | 9 + 1 | 6 + 1 | 8 + 1 | 7 + 1 | 8 + 1 |
| Stops after approval | 0 | 0 | 0 | 0 | 0 |
| Standard independent replay | Passed | Passed | Passed | Passed | Passed |

Run 22 had the lowest cost and token count of these five runs. Run 18 was 4m 10s faster. Compared with run 20, run 22 saved 10.2% of tokens and 15.2% of estimated cost. Its three-second overall time advantage included a 58-second slowdown after approval. Run 19 lacks usage for one timeout.

## Where the savings came from

| Stage | 21 tokens | 22 tokens | 21 USD | 22 USD |
|---|---:|---:|---:|---:|
| Discussion through planning | 260,520 | 117,688 | 2.329 | 1.120 |
| Analysis and edits | 80,365 | 63,025 | 0.009 | 0.007 |
| Verification including baselines | 356,826 | 253,973 | 1.119 | 0.472 |
| Execution review | 366,781 | 300,840 | 2.987 | 2.445 |
| Manager calls | 12,483 | 0 | 0.106 | 0 |
| Execution subtotal including FINAL | 816,455 | 617,838 | 4.221 | 2.923 |
| FINAL alone, already included | 151,104 | 188,088 | 0.881 | 1.230 |

- **Understanding.** All 13 [operator inputs](inputs.txt) matched run 21. Both documents mapped four screens. Planning separated the backend test from the cancellation change, covered both mandatory regressions and passed review on the first attempt. Fewer planning retries account for part of the improvement. One run cannot isolate the effect of the code changes from differences in plans and generated tests.
- **Before editing.** Three Luna calls used 37,019 tokens. All [five requested examples](originals.json) were recorded on the first attempt. Run 21 had four gaps after retry. The specific examples varied between plans. No manager call or operator recovery was needed this time.
- **Corrections.** Review of R-001 required direct evidence that approved requests had no Cancel button. A supplemental check then lost the runner environment needed to import uvicorn. Deliberator corrected both issues and reran the checks.
- **FINAL.** The controller ran the reviewed R-008 backend script afresh on the first attempt. A Chrome locator matched both a heading and navigation button. The retry passed the browser checks and file audit but lacked fresh independent backend coverage. Review caught this. Astra repaired the script and the third attempt passed all three journeys, five checkpoints, backend matrix and file audit. Among FINAL calls, the [handoffs](handoffs.csv) show freshComponents on call 37 only and freshInventory on calls 37, 39 and 42. Flags record field names only. A grouped request may include empty fields. A useful next experiment is to retain the eligible backend script across browser-only repairs and run it afresh each time. Keep all access and source checks and independent review.
- **Cost.** Execution review was 60.5% of total estimated cost. Luna handled 23 calls and 312,197 tokens for $0.0435. Astra handled 20 calls and 423,329 tokens for $4.0001. The [ledger](calls.csv) includes 684,712 input tokens (3,840 cached) and 50,814 output tokens. Estimates use Deliberator’s standard 2026-12-13 rates. Actual billing can differ. Elapsed time includes operator response delays and excludes setup, separate replay and operator usage.

## Independent quality checks

Both clean fixtures started at tree `50c3317582f3c59dc39032e6e4252a3445346a32`. The live run followed the [fixture instructions](../README.md) with `--with-regressions`, a new Deliberator home, matching dependency files and copied installed packages. The original Atlas journey passed before the prompt. Agents received no prior patch, state or results. The only approved verification grants were workspace writes and local server access, which also allows outbound connections.

The [generated patch](feature.patch) reproduced the live changes to exactly three files. The [standard replay](replay.txt) matched runs 18–21 byte for byte. [Backend parity](backend-parity.txt), [preservation](preservation.txt) and the [additional Chrome observations](followup.txt) matched before and after the patch on the independent copy. These include stale decisions, reload, ownership, extreme request IDs, reservation and sign-in recovery.

**Two-book difference.** While Atlas cancellation was held, Birch’s Cancel button was [disabled in run 22](pending22.txt) and [enabled in run 21](../twenty-first/pending21.txt). Both enabled it after release. The generated page uses a single submission lock for the entire list. The approved regression specifies the selected request only. Concurrent cancellation availability was outside that check. The probe observes button availability only.

To repeat the checks from a fresh prepared replay directory with dependencies installed, set `bench` to the absolute path of `benchmarks/journeys` and use the following commands.

```bash
set -eu
d="$bench/twenty-second"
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
python3 -B pending.py | cmp - "$d/pending22.txt"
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
