# Chapter House • run 21

[Deliberator d351a28](https://github.com/keitamoustapha913/coding-collaborator/commit/d351a28a4f88749a2399911dd2bc221ce1f98fcc) completed all seven requirements and fresh FINAL without operator help after approval. The independent replay matched the three preceding runs. **Run 21 used 258,046 more tokens, cost an estimated $1.78 more and took 12m 35s longer than run 20.**

| Measure | [18](../eighteenth/README.md) | [19](../nineteenth/README.md) | [20](../twentieth/README.md) | [21](calls.csv) |
|---|---:|---:|---:|---:|
| Reported tokens | 748,569 | ≥928,370 | 818,929 | 1,076,975 |
| Estimated API equivalent | $4.33 | ≥$6.02 | $4.77 | $6.55 |
| First prompt through last call | 20m 01s | 33m 49s | 24m 14s | 36m 49s |
| Active calls, overlaps counted once | 17m 03s | 29m 46s | 20m 47s | 31m 43s |
| First prompt to approval | 7m 31s | 14m 28s | 7m 40s | 10m 35s |
| Approval through last call | 12m 30s | 19m 21s | 16m 34s | 26m 14s |
| Priced / attempted calls | 43/43 | 49/50 | 45/45 | 53/53 |
| Peak reported context | 28,734 | 30,390 | 27,976 | 34,052 |
| Reported compactions | 0 | 0 | 0 | 0 |
| Reviewed requirements plus fresh FINAL | 9 + 1 | 6 + 1 | 8 + 1 | 7 + 1 |
| Stops after approval | 0 | 0 | 0 | 0 |
| Independent replay | Passed | Passed | Passed | Passed |

Relative to run 20, tokens increased 31.5%, estimated cost 37.4% and elapsed time 51.9%. Against run 18, the increases were 43.9%, 51.3% and 83.9%. One run 19 timeout had no usage report. Its total tokens and cost are lower bounds.

## Where the increase came from

| Stage | 20 tokens | 21 tokens | Difference | 20 USD | 21 USD |
|---|---:|---:|---:|---:|---:|
| Discussion through planning | 188,866 | 260,520 | +71,654 | 1.693 | 2.329 |
| Analysis and edits | 84,993 | 80,365 | −4,628 | 0.009 | 0.009 |
| Verification including baselines | 269,158 | 356,826 | +87,668 | 0.823 | 1.119 |
| Execution review | 260,127 | 366,781 | +106,654 | 2.107 | 2.987 |
| Manager | 15,785 | 12,483 | −3,302 | 0.135 | 0.106 |
| Execution subtotal including FINAL | 630,063 | 816,455 | +186,392 | 3.074 | 4.221 |
| FINAL alone, already included | 49,026 | 151,104 | +102,078 | 0.238 | 0.881 |

- **Planning.** Both documents described four screens. Book release and queue refresh shared one requirement. All seven requirements were mapped to one feature. The reviewer retrieved additional files and requested two plan revisions, including a targeted correction to R-001, R-002 and shared decisions. The operator supplied the [same answers](inputs.txt) as run 20, without recovery prompts.
- **Original behavior.** Three baseline calls used 40,528 tokens. Four original examples were incomplete after an automatic retry. Review later required the agents to reconstruct the original version from saved sources and verify file hashes. The history comparison and the normal borrowing and authentication comparisons passed. Calls 32–35 and 46–47 used 145,018 tokens and $1.344 including the recovery, manager and follow-up reviews. These totals overlap the table. They include necessary verification work and do not estimate avoidable cost.
- **Early checks and repairs.** The controller ran the approved project checks before supplemental design on both UI assignments. Their primary checks passed, so this run cannot establish the savings from catching a build failure early. Luna repaired two supplemental browser mistakes, locating the member name and returning to the catalogue for a second reservation. Calls 26 and 30 together used 20,618 tokens. No further product edits were required.
- **Feature sharing.** Call 38 combined release and normal borrowing checks into one Luna request using 28,655 tokens. The controller also recorded 12 reused command observations across original and edited checks. The borrowing test read a status method without calling it. That task needed correction and separate original evidence. Its six individual follow-up calls cost $1.170 and 157,223 tokens excluding the shared request. The [handoff flags](handoffs.csv) record field names, including optional keys in grouped requests. No call recorded correctionDelta. A shared request does not establish net savings.
- **Final verification.** The first draft used an invalid planning file reference. Two Luna drafts took 311 seconds together. The subsequent attempt mixed incompatible JavaScript module syntax and missed an existing HTML file in the scope comparison. Astra diagnosed and repaired the check. The fresh final review accepted the three exact Chrome commands and eight supplemental cases covering retry, stale actions, ordinary borrowing, authentication, ownership, ordering, baseline and scope. FINAL took 7m 27s from its first call to approval, compared with 2m 31s in run 20.

The most promising next work is to capture the missing original observations before editing, provide the verifier with valid file references and a controller-generated inventory, and validate embedded browser scripts before launching tests. Keep all acceptance criteria and an independent fresh FINAL. The different plans and generated tests limit causal claims about any individual optimization.

## Independent checks

The live and replay copies both started at tree `50c3317582f3c59dc39032e6e4252a3445346a32`. Follow the [fixture instructions](../README.md) with `--with-regressions` for the live run. Installed dependencies were copied after matching requirements and package files. The prompt and regression examples matched run 20. The original Atlas journey passed before the first prompt. Discovery used a public loopback preview and a fresh Deliberator home. The implementation used disposable test accounts and SQLite. No earlier plan, patch, evidence or conversation was supplied.

On a separate fresh fixture, [backend](backend-parity.txt) and [preservation](preservation.txt) observations matched before and after applying the [generated patch](feature.patch). The [replay](replay.txt) matched runs 18–20 byte for byte, including the three edited paths. The two-book [probe](../nineteenth/pending.mjs) confirmed that [Birch remained available](pending21.txt) while Atlas cancellation was held. This tests button availability only.

The extra [Chrome probe](followup.mjs) covers R-001.preserve2, R-002.preserve1 and R-005.preserve2–3. It compares normal response shapes, pending and approved histories, absence of Cancel after approval, Ben's reservation restrictions and recovery from failed login through sign-out. The [results](followup.txt) matched before and after. The operator fixed a page-versus-locator mistake in this external probe before collecting the original result. No independent probe output went to the agents.

From the root of a fresh prepared replay fixture with dependencies installed, set `bench` to the absolute path of this repository's `benchmarks/journeys` directory and run these checks.

```bash
set -eu
d="$bench/twenty-first"
python3 -B "$d/followup.py" >original.txt
git -C web apply "$d/feature.patch"
python3 -B "$d/followup.py" >edited.txt
cmp original.txt edited.txt
cmp edited.txt "$d/followup.txt"
git -C web diff --check
```

The [ledger](calls.csv) reports 1,007,148 input tokens including 19,615 cached, plus 69,827 output tokens. Estimates use Deliberator's standard 2026-12-13 rates. Wall time includes operator response delays. Setup, independent replay and operator usage are excluded. API estimates may differ from actual charges.
