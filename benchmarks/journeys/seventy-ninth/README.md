# Chapter House • run 79

**Autonomous after approval. Both targets missed.** Fresh tree 50c3317582f3c59dc39032e6e4252a3445346a32 and controller c65c69f. [Inputs](inputs.txt) match the reference. All seven outcomes and fresh FINAL passed. The six independent comparisons matched the final patch. git diff --check reported one trailing space at ui/api.ts line 15. The measured patch is unchanged.

| After approval | Calls | Tokens | Estimated API equivalent | Elapsed | Outcome |
|---|---:|---:|---:|---:|---|
| [64](../sixty-fourth/) | 33 | 709,485 | $2.6455 | 11m34s | Complete |
| [74](../seventy-fourth/) | 37 | 726,480 | $2.7396 | 13m43s | Complete |
| [77](../seventy-seventh/) | 44 | 1,039,760 | $4.5329 | 18m19s | Complete |
| 79 | 47 | 998,645 | $4.3757 | 14m31s | Complete |

[Calls](calls.csv) measured from first prompt. Approval at 487,962 ms, last call ended at 1,358,593 ms. Before approval 15 calls used 257,595 tokens and $1.998526. Combined 62 calls used 1,256,240 tokens and $6.374271. No reported compactions. External checks excluded.

The reviewer requested a specific overlapping failure sequence in FINAL. Four FINAL review calls used 192,203 tokens and $1.7418 including a disputed narrow review and full escalation. Review accounted for $4.316495 across the execution.
