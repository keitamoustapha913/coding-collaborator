# Chapter House • run 42

**Stopped during planning.** Controller 3a7c2f2 used live agents on a clean fixture with the four project checks and tree `50c3317582f3c59dc39032e6e4252a3445346a32`. The [inputs](inputs.txt) match [run 41](../forty-first/README.md) through planning. A driver entered the first nine at matching prompts. The operator reviewed the recap and document coverage before advancing.

| Completed portion | Tokens | Estimated API equivalent |
|---|---:|---:|
| Discovery through documents | 74,110 | $0.5654 |
| Planning to stop | 54,629 | $0.5344 |
| Total through stop | 128,739 | $1.0998 |

[11 calls](calls.csv) took 265.9 active seconds in 285.7 elapsed seconds from first prompt through last response. Peak reported context was 23,226 with zero compactions. Costs use configured prices. No [execution handoffs](handoffs.csv) occurred.

Both planner attempts failed command validation. The saved proposal contained eight empty expected outputs across the original and edited checks. The wrapper delegates output to a child process. The operator exited at the retry prompt. No application edits, approval, final verification or post-edit audit occurred.

Discovery through documents used 1,181 fewer tokens than run 41. The specification had seven requirements versus eight, so the difference cannot be attributed to the blueprint change alone. Planning stopped earlier. The partial totals do not establish end-to-end savings or autonomy.
