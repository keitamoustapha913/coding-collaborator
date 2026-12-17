# Chapter House • run 25

[Deliberator 496e0d3](https://github.com/keitamoustapha913/coding-collaborator/commit/496e0d364cd34b9baa5a1b110674a0e7c891c01f) completed seven requirements and fresh final verification. Execution was autonomous after approval. Discovery and planning required three recoveries. Two interrupted calls returned no usage, so **overall savings are unconfirmed**.

| Measure | [22](../twenty-second/README.md) | [23](../twenty-third/README.md) | [24](../twenty-fourth/README.md) | [25](calls.csv) |
|---|---:|---:|---:|---:|
| Reported tokens | 735,526 | 1,081,861 | 1,238,757 | ≥787,939 |
| Estimated API equivalent | $4.04 | $5.43 | $8.71 | ≥$4.89 |
| First prompt through last call | 24m 11s | 38m 53s | 40m 39s | 58m 42s |
| Active calls, overlaps counted once | 20m 26s | 32m 30s | 35m 26s | 54m 16s |
| First prompt to approval | 6m 39s | 9m 55s | 21m 19s | 42m 35s |
| Approval through last call | 17m 32s | 28m 58s | 19m 20s | 16m 07s |
| Priced / attempted calls | 43/43 | 56/56 | 64/64 | 40/42 |
| Peak reported context | 30,213 | 38,933 | 32,297 | 30,859 |
| Reported compactions | 0 | 0 | 0 | 0 |
| Reviewed requirements plus fresh FINAL | 8 + 1 | 7 + 1 | 8 + 1 | 7 + 1 |
| Stops after approval | 0 | 1 | 0 | 0 |
| Standard independent replay | Passed | Passed | Passed | Passed |

Compared with run 24, execution saved **138,022 tokens (22.3%), $0.57 (22.0%) and 3m 13s (16.7%)**. All 25 execution calls reported usage. The complete session took 18m 03s longer. Run 22 remains faster and cheaper even when counting only the known usage in run 25. Task grouping and model outputs vary, so a single run cannot isolate the effect of the planning changes.

| Stage | 24 tokens | 25 tokens | 25 estimated USD |
|---|---:|---:|---:|
| Discussion and documents | 54,685 | ≥83,098 | ≥0.473 |
| Planning including recovery | 564,897 | ≥223,688 | ≥2.392 |
| Analysis and edits | 53,527 | 54,811 | 0.006 |
| Verification including baselines | 275,100 | 169,221 | 0.027 |
| Execution review | 267,113 | 257,121 | 1.990 |
| Manager calls | 23,435 | 0 | 0 |
| Execution subtotal including FINAL | 619,175 | 481,153 | 2.023 |
| FINAL alone, already included | 94,634 | 126,292 | 0.852 |

## Discovery and recovery

The [operator inputs](inputs.txt) follow run 22. Discovery identified seven interface files and eleven possible routes. Both generated documents mapped four screens. The agreement covered ownership and conflicts, persistent history, book availability, queue refresh, existing borrowing and sign-out, three permitted files and the two-book Chrome journeys. Workspace writes and local server access were approved for checks. The latter also permits outbound connections.

1. Discovery readback timed out after 126.5 seconds. The operator repeated the same input.
2. Astra requested four additional sources. Luna received a 70,164-byte correction request covering four assignments and two global sections. It continued streaming for 26m 47s without returning a usable draft. The operator terminated that request and confirmed restarting planning from the saved documents. The inventory was reused. The inactivity timeout resets on streaming events. The underlying cause of the prolonged generation is unknown.
3. The next approval returned no acceptance rows. A second review supplied checks but failed local validation of which complete test groups to repeat. The operator requested a planning retry without changing scope. Another empty approval was corrected automatically. No targeted acceptance repair call was recorded. The schema allows null for rejection and still permits it alongside an approval. Local validation prevented either empty approval from authorizing edits.

The [ledger](calls.csv) records 726,383 input tokens including 34,192 cached, plus 61,556 output tokens. Astra accounted for 499,713 tokens and $4.847. Luna accounted for at least 288,226 tokens and $0.040. Calls 3 and 11 were unpriced. Both waits are included in elapsed time. Estimates use Deliberator's recorded 2026-12-13 rates and exclude the operator, fixture setup and independent replay. They are separate from billing. See [handoffs](handoffs.csv) for recorded context flags.

## Verification and independent replay

The controller retried only the missing R-005 observation. All [26 fields](fields.json) were present in [four observations](originals.json) before editing. The [review records](reviews.json) show two gaps despite successful execution. R-002 needed evidence that no separate success panel appeared after reload. FINAL needed an exact check of the full history presentation. Luna repaired each check. Fresh FINAL reran the backend component and browser journeys. Three Astra FINAL reviews used 89,484 tokens. No operator edited code, modified saved state or guided execution.

Both copies started from tree `50c3317582f3c59dc39032e6e4252a3445346a32` with reviewed regressions, matching dependency files and copied installed packages. The original Atlas flow passed before discovery. The [patch](feature.patch) reproduced the final diff in exactly three files. The [standard replay](replay.txt), [backend checks](backend-parity.txt), [preservation checks](preservation.txt) and [additional browser observations](followup.txt) matched run 24 byte for byte. The latter three matched the unmodified copy too. In the [two-book check](pending25.txt), Birch stayed enabled while Atlas cancellation was outstanding. In run 24 it was disabled until Atlas settled. This check measured button availability only.

The next priorities are a bounded streaming duration with automatic recovery, an approval response that cannot omit checks, and targeted repair of invalid final replay selections. Keep the independent review and fresh final execution.

To repeat on a fresh fixture with dependencies installed, set `bench` to the absolute path of `benchmarks/journeys` and run from the generated directory.
```bash
set -eu
d="$bench/twenty-fifth"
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
python3 -B pending.py | cmp - "$d/pending25.txt"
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
