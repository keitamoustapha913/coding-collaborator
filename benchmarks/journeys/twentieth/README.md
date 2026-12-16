# Chapter House • twentieth live benchmark

[Deliberator f83eab8](https://github.com/keitamoustapha913/coding-collaborator/commit/f83eab881fc3e0b9fb474615c645a12ff49b0109) completed eight requirements and a fresh integrated journey. The operator answered the normal discovery, review and permission questions. There were no recovery prompts before approval and no operator input between authorization and completion.

| Measure | [16](../sixteenth/README.md) | [17](../seventeenth/README.md) | [18](../eighteenth/README.md) | [19](../nineteenth/README.md) | [20](calls.csv) |
|---|---:|---:|---:|---:|---:|
| Reported tokens | 1,168,340 | ≥1,454,148 | 748,569 | ≥928,370 | 818,929 |
| Estimated API equivalent | $8.43 | ≥$9.68 | $4.33 | ≥$6.02 | $4.77 |
| First prompt through last call | 34m 01s | 42m 00s | 20m 01s | 33m 49s | 24m 14s |
| Active calls, overlaps counted once | 29m 14s | 36m 41s | 17m 03s | 29m 46s | 20m 47s |
| First prompt to approval | 7m 04s | 11m 13s | 7m 31s | 14m 28s | 7m 40s |
| Approval through last call | 26m 57s | 30m 47s | 12m 30s | 19m 21s | 16m 34s |
| Priced / attempted calls | 61/61 | 79/81 | 43/43 | 49/50 | 45/45 |
| Peak reported context | 29,400 | 33,611 | 28,734 | 30,390 | 27,976 |
| Reported compactions | 0 | 0 | 0 | 0 | 0 |
| Stops after approval | 1 | 0 | 0 | 0 | 0 |
| Independent replay | Passed | Passed | Passed | Passed | Passed |

Compared with run 19, usage fell by at least 109,441 tokens (11.8%), estimated cost by at least $1.25 (20.8%) and elapsed time by 9m 35s (28.3%). One unmetered timeout makes run 19 a lower bound. Run 18 remains ahead by 70,360 tokens, $0.44 and 4m 13s. Run 20 used 9.4% more tokens, cost 10.1% more and took 21.1% longer than run 18.

## Where the time and tokens went

| Stage | 18 tokens | 19 tokens | 20 tokens | 18 USD | 19 USD | 20 USD |
|---|---:|---:|---:|---:|---:|---:|
| Discussion through planning | 169,393 | ≥340,536 | 188,866 | 1.599 | ≥3.221 | 1.693 |
| Analysis and edits | 52,590 | 60,122 | 84,993 | 0.006 | 0.007 | 0.009 |
| Verification including baselines | 231,141 | 288,307 | 269,158 | 0.207 | 0.864 | 0.823 |
| Execution review | 295,445 | 205,600 | 260,127 | 2.517 | 1.646 | 2.107 |
| Manager | 0 | 33,805 | 15,785 | 0 | 0.284 | 0.135 |
| Execution subtotal including FINAL | 579,176 | 587,834 | 630,063 | 2.730 | 2.801 | 3.074 |
| FINAL alone, already included | 45,847 | 120,429 | 49,026 | 0.209 | 0.926 | 0.238 |

Planning accounted for the overall savings. The specification succeeded on the first attempt. The planning reviewer retrieved missing files, had the planner revise the browser checks and corrected incomplete acceptance examples automatically. After approval, execution took 2m 47s less than run 19 but used 7.2% more tokens and cost 9.8% more. The different requirement counts (nine, six and eight) and model variability limit causal claims.

- **Grouping.** Both documents mapped four screens. Six outcomes covered cancellation, one protected ordinary borrowing and one audited edit scope. The two writers worked in sequence across shared files. Four tasks reused the first original browser observation. After editing, history, rebooking and normal borrowing each reused three matching browser observations from the queue task. The scheduler proposed a shared verifier request for history and rebooking, but the ledger shows two separate calls. History and queue refresh actually shared one review (call 36) with separate verdicts. Project-owned Chrome suites used disposable environments. This run does not measure persistent login reuse.
- **Corrections.** A TypeScript build caught an incorrectly typed lookup for confirmed cancellations. Luna corrected it. Review also required a second activation attempt while a response was delayed. The release check needed stronger evidence from separate browser contexts and a direct comparison of request IDs. Luna and Astra attempted a repair, then the manager redirected the verifier after invalid edit formatting. R-001 and R-004 together consumed 348,425 tokens across all their calls, including first attempts. See [handoffs](handoffs.csv) and [call timings](calls.csv).
- **Final verification.** Luna prepared the final check. The runner executed ordinary Atlas, Atlas Cancel and Birch Cancel afresh and reran the reviewed backend component. Astra checked fresh evidence including interrupted requests, stale actions, ownership, authentication, unchanged rows on conflicts and both integer limits. FINAL took two calls compared with six in run 19.

## Reproduction and quality

Follow the [fixture instructions](../README.md) with `--with-regressions`. The original Git tree was `50c3317582f3c59dc39032e6e4252a3445346a32`. Only installed dependencies were copied from run 19 after matching dependency files. The prompt and both regression examples matched. The ordinary Atlas journey passed before the first prompt. A fresh Deliberator home, public loopback preview and [identical answers to run 18](inputs.txt) drove the real CLI from discovery through completion. No prior plan, edits, evidence or session state were supplied.

A separate clean tree at the same revision supplied the original [backend](backend-parity.txt) and [preservation](preservation.txt) results using [compare.py](../sixteenth/compare.py) and [preserve.py](../seventeenth/preserve.py). After applying [the generated patch](feature.patch), both comparisons matched exactly. The three Chrome journeys, extra.py and linked/parity.py produced [identical results](replay.txt) to runs 18 and 19, including the same three modified paths. The diff remained identical after replay and passed git diff --check.

The [two-book probe](../nineteenth/pending.mjs) also found that Birch's Cancel button [remained enabled](pending20.txt) while Atlas cancellation was held. Runs 18 and 19 temporarily disabled both. This observation concerns button availability only. Simultaneous cancellation was outside the approved criteria.

The ledger reports 766,413 input tokens (7,808 cached) and 52,516 output tokens. Estimates use Deliberator's standard 2026-12-13 rates and unrounded values for comparisons. Elapsed time includes operator response delays. Setup, independent replay and operator usage are excluded. API equivalents are estimates, not billing records.
