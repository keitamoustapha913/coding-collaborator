# Chapter House • run 29

[Deliberator 54357a2](https://github.com/keitamoustapha913/coding-collaborator/commit/54357a25062286b4fa2338851bcc6f535b3ceca0) delivered the three-file change and passed fresh verification. The second Cancel button stayed usable. **One manual planning retry** broke end-to-end autonomy. After approval, execution finished without operator assistance.

| Measure | [27](../twenty-seventh/README.md) | [28](../twenty-eighth/README.md) | [29](calls.csv) |
|---|---:|---:|---:|
| Tokens | 993,483 | 752,371 | 1,468,712 |
| Estimated API equivalent | $5.14 | $3.64 | $7.52 |
| First prompt to last model response | 36m 09s | 30m 25s | 50m 10s |
| Active calls, overlaps counted once | 30m 56s | 25m 00s | 42m 33s |
| Approval through last response | 24m 58s | 22m 24s | 35m 43s |
| Priced calls | 53/53 | 42/42 | 81/81 |
| Peak reported context | 39,210 | 29,863 | 40,207 |
| Reported compactions | 0 | 0 | 0 |
| Reviewed requirements plus fresh FINAL | 7 + 1 | 7 + 1 | 9 + 1 |
| Stops after approval | 0 | 0 | 0 |
| Original fields / structured readings | 41 / 6 | 12 / 4 | 119 / 19 |
| Standard independent replay | Pass | Pass | Pass |
| Birch enabled while Atlas pending | Yes | No | Yes |

Run 29 used 95.2% more tokens, cost an estimated 106.4% more and took 19m 45s longer than run 28. Against run 27, tokens rose 47.8%, cost rose 46.4% and elapsed time grew by 14m 01s. Percentages use unrounded ledger values. Times include operator response delays and exclude fixture preparation and separate replay.

## Comparable scope and operator actions

Two disposable copies started from tree `50c3317582f3c59dc39032e6e4252a3445346a32` with reviewed regressions and copied installed dependencies after checking the manifests. The original Atlas flow passed. A fresh Deliberator home used the public loopback preview. Only workspace writes and local server permissions were approved for verification. The latter also permit outbound connections.

The [operator transcript](inputs.txt) preserves run 28's inputs in order and adds two exchanges. Deliberator asked about other pending books. The answer confirmed independent buttons during delays and after failures, matching run 27. Both documents recorded the choice. This stronger explicit agreement and the resulting plan make the comparison observational. Requirement counts alone cannot measure quality.

Astra rejected a [partial replacement checkpoint](planning-stop.txt) after Luna narrowed the final replay. The controller returned to the operator. One “retry planning” and confirmation resumed the same session, retaining the inventory. The two additional planning calls cost 66,619 tokens and an estimated $0.916. All attempts count in the total. Approval came 14m 27s after the first input.

## Where the extra work went

| Stage | 28 tokens | 29 tokens | 29 estimated USD |
|---|---:|---:|---:|
| Conversation and documents | 53,797 | 75,519 | 0.607 |
| Planning including recovery | 114,117 | 231,164 | 2.283 |
| Analysis and edits | 50,191 | 51,502 | 0.006 |
| Verification, mapping and repair advice | 258,838 | 595,261 | 0.247 |
| Execution review | 258,644 | 435,443 | 3.703 |
| Manager | 16,784 | 79,823 | 0.678 |
| FINAL alone, included above | 99,833 | 94,293 | 0.626 |

Verification and execution review account for 71.6% of the token increase. The [ledger](calls.csv) records 1,348,146 input tokens including 24,192 cached and 120,566 output tokens. Luna used 710,338 tokens on 47 calls ($0.100132). Astra used 758,374 on 34 calls ($7.423088). Costs use the app's recorded API equivalents. They do not measure a subscription bill.

The [baseline](originals.json) contains all [119 required values](fields.json) across 78 different field names. Sixteen readings succeeded initially. Only three needed another attempt. The plan covered login failures, navigation, empty and loaded views, ownership, queue changes and sign-out. Some observations overlap across requirements. Field counts alone cannot establish complete coverage.

The manager intervened six times. R-001 needed consistent coordinate rounding and an observation before navigating away. R-002 spent four mapping calls linking assertions to evidence. R-004 and R-007 needed help preparing supplemental checks. The [handoff flags](handoffs.csv) show correction advice on the R-003/R-005 group, R-009 and FINAL. They do not show whether an agent applied each hint. The [review history](reviews.json) includes a fresh backend replay and five final browser scenarios. FINAL used three calls including a specialist review.

## Independent checks

The [patch](feature.patch) reproduced the final diff byte for byte. The [standard replay](replay.txt), [API checks](backend-parity.txt), [preservation checks](preservation.txt) and [additional UI checks](followup.txt) matched run 28. The latter three matched the original app as well. The [two-book check](pending29.txt) matched run 27.

The [additional Chrome probe](independent.mjs) exercised a real Birch cancellation after a simulated Atlas conflict, during a delayed simulated conflict and during a delayed successful response after a real Atlas commit. [All three passed](independent.txt) including reload. Repeating these checks on the two older patches passed on run 27 and failed at the disabled Birch button on run 28. The probe ran on a separate fixture with no feedback to Deliberator.

For reproduction follow [run 28's replay instructions](../twenty-eighth/README.md#independent-replay) using twenty-ninth and pending29.txt instead. From the patched fixture root with bench pointing to the journeys directory, run the extra checks.

```bash
set -eu
cp "$bench/twenty-ninth/independent.mjs" .
sed 's/extra.mjs/independent.mjs/' extra.py > independent.py
for mode in 0 1 2; do
  CONCURRENT=$mode python3 -B independent.py
done > observed-independent.txt
cmp observed-independent.txt "$bench/twenty-ninth/independent.txt"
```
