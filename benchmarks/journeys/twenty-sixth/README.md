# Chapter House • run 26

[Deliberator a6024be](https://github.com/keitamoustapha913/coding-collaborator/commit/a6024beb9716c27226b0f30fd9cac4b805efc3e2) completed all eleven requirements and fresh final verification with **one manual planning retry and no intervention after approval**. The unchanged benchmark passed independent replay. One pre-edit authorization check failed internally and was verified separately.

| Measure | [22](../twenty-second/README.md) | [23](../twenty-third/README.md) | [24](../twenty-fourth/README.md) | [25](../twenty-fifth/README.md) | [26](calls.csv) |
|---|---:|---:|---:|---:|---:|
| Reported tokens | 735,526 | 1,081,861 | 1,238,757 | ≥787,939 | 1,207,069 |
| Estimated API equivalent | $4.04 | $5.43 | $8.71 | ≥$4.89 | $5.19 |
| First prompt through last call | 24m 11s | 38m 53s | 40m 39s | 58m 42s | 33m 51s |
| Active calls, overlaps counted once | 20m 26s | 32m 30s | 35m 26s | 54m 16s | 30m 57s |
| First prompt to approval | 6m 39s | 9m 55s | 21m 19s | 42m 35s | 11m 33s |
| Approval through last call | 17m 32s | 28m 58s | 19m 20s | 16m 07s | 22m 18s |
| Priced / attempted calls | 43/43 | 56/56 | 64/64 | 40/42 | 78/78 |
| Peak reported context | 30,213 | 38,933 | 32,297 | 30,859 | 33,648 |
| Reported compactions | 0 | 0 | 0 | 0 | 0 |
| Reviewed requirements plus fresh FINAL | 8 + 1 | 7 + 1 | 8 + 1 | 7 + 1 | 11 + 1 |
| Stops after approval | 0 | 1 | 0 | 0 | 0 |
| Standard independent replay | Passed | Passed | Passed | Passed | Passed |

Compared with run 25, time to approval fell by 31m 02s. Execution took 6m 11s longer, leaving an overall saving of 24m 51s (42.3%). Two unpriced calls in run 25 prevent exact overall token and cost comparisons. Compared with fully priced run 24, run 26 used 31,688 fewer tokens (2.6%), cost $3.52 less (40.4%) and finished 6m 48s sooner (16.7%). Run 22 remains the most efficient of these five.

## Where the work went

| Stage | 24 tokens | 25 tokens | 26 tokens | 26 estimated USD |
|---|---:|---:|---:|---:|
| Discussion and documents | 54,685 | ≥83,098 | 55,365 | 0.491 |
| Planning including recovery | 564,897 | ≥223,688 | 202,870 | 1.189 |
| Analysis and edits | 53,527 | 54,811 | 103,650 | 0.011 |
| Verification, mapping and repair advice | 275,100 | 169,221 | 459,356 | 0.149 |
| Execution review | 267,113 | 257,121 | 339,993 | 2.957 |
| Manager calls | 23,435 | 0 | 45,835 | 0.392 |
| Execution subtotal including FINAL | 619,175 | 481,153 | 948,834 | 3.510 |
| FINAL alone, already included | 94,634 | 126,292 | 87,073 | 0.471 |

Both executions were fully priced. Run 26 used 467,681 more execution tokens (97.2%) and cost $1.49 more (73.5%) than run 25. Verification accounted for 62% of the token increase. Execution review accounted for 84% of run 26 execution cost. Calls tagged R-001 and R-006 alone used 400,929 tokens, excluding baselines. Requirements were grouped differently, so the results cannot establish how much each change caused.

The [ledger](calls.csv) includes 1,112,816 input tokens including 16,128 cached and 94,253 output tokens. Luna handled 50 calls and 684,779 tokens ($0.093). Astra handled 28 calls and 522,290 tokens ($5.098). Estimates use Deliberator's recorded 2026-12-13 rates. Timing includes approval delays and excludes fixture setup and independent replay. Operator usage is excluded. See the [handoff flags](handoffs.csv) for recorded context transfers.

## Discovery and autonomy

The two fresh fixtures started at tree `50c3317582f3c59dc39032e6e4252a3445346a32` with reviewed regressions, matching dependency files and copied installed packages. The original Atlas flow passed before discovery. The [operator inputs](inputs.txt) match run 22 except for one retry and confirmation. Discovery identified seven interface files and eleven possible routes. Both documents mapped four screens. Queue removal, renewed availability, conflict handling and independent backend testing received separate requirements. Approved access was workspace writes and local server access, which also allows outbound connections. The public loopback preview was for discovery.

Several tasks incorrectly listed R-006, a check with no edits, as a producer of code required for verification. The local validator reported one offending link at a time. Four Luna repairs used 91,581 tokens in 84 seconds before the five-draft limit stopped planning at R-007. The operator requested a planning retry without changing scope. The next plan passed a single independent review. There were no incomplete approvals, prolonged streams or oversized replay repairs, so this run did not exercise every recovery mechanism.

## Verification quality

All [80 planned values](fields.json) appeared in [nine saved original observations](originals.json). Separately, the original R-006 script could not import catalog while starting the isolated API. Deliberator recorded the failed baseline and continued. The independent [API comparison](backend-parity.txt) confirmed identical 401 guest and 403 librarian responses on the untouched and patched fixtures. The application's behavior was verified, but the internal pre-edit evidence remained incomplete.

The [review records](reviews.json) include a TypeScript compilation error, two backend setup timeouts and a catalogue timing failure. Agents repaired these without operator input. The reviewer rejected successful R-006 checks until cancellation was exercised immediately after approval. FINAL initially demonstrated separate original and replacement request identities for Atlas only. Luna extended that check to Birch. All three primary Chrome journeys and supplemental checks ran again before approval. This plan ran independent backend checks before FINAL.

The [patch](feature.patch) reproduced the final diff in exactly the approved three files. The [standard replay](replay.txt), [API checks](backend-parity.txt), [preservation checks](preservation.txt), [extra Chrome observations](followup.txt) and [two-book check](pending26.txt) matched run 25 byte for byte. API, preservation and extra Chrome observations matched the untouched copy too. Birch remained enabled while Atlas cancellation was outstanding.

Next, collect all invalid verification dependencies before requesting a correction, repair failed original checks before relying on them, and share backend setup across related checks while keeping separate assertions and independent review.

To repeat on a fresh fixture with dependencies installed, set `bench` to the absolute path of `benchmarks/journeys` and run from the generated directory.
```bash
set -eu
d="$bench/twenty-sixth"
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
python3 -B pending.py | cmp - "$d/pending26.txt"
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
