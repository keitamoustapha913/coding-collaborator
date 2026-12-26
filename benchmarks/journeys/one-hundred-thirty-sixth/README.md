# Chapter House • run 136

**Both post-approval targets met in one autonomous execution.** Fresh tree 50c3317582f3c59dc39032e6e4252a3445346a32 and Deliberator a8418b3. Six of six requirements and fresh FINAL passed. One planning retry before approval. No intervention after approval.

| Phase | Calls | Tokens | Estimated USD | Wall time |
| --- | ---: | ---: | ---: | ---: |
| Discovery through approval | 36 | 806,320 | $4.925446 | 15m52.873s |
| Approval through completion | 41 | 763,641 | $2.868905 | 8m32.965s |
| Total | 77 | 1,569,961 | $7.794351 | 24m25.838s |

Measured from first prompt. Approval at 952,873 ms and controller completion at 1,465,838 ms. The execution clock includes original observations, implementation, verification, repair and final review. All [calls](calls.csv) priced, no compactions, peak 48,663 tokens. Cost is a model usage estimate. Review accounted for $2.820585 after approval.

FINAL initially waited for an empty queue while another request remained pending. The agents corrected that expectation and freshly reran the primary commands, R-005, R-004, R-002, R-003 and supplemental checks before [independent review](reviews.json). The [final patch](feature.patch.gz) changed only api/requests.py, ui/api.ts and ui/pages/Mine.tsx.

An independent parallel replay in a separate clean copy matched all six reference outputs from run 38. The final patch was compared byte for byte with the audited patch. See [backend](backend-parity.txt), [preservation](preservation.txt), [follow-up](followup.txt), [independence](independent.txt), [replay](replay.txt) and [pending state](pending136.txt).

Run 125 cost $2.763902 and took 600.088 seconds. This run used 61,088 more tokens and cost $0.105003 more while finishing 87.123 seconds sooner. Run 132 took 543.971 seconds and cost $3.295668. The same benchmark inputs can produce different requirement groupings and repair workloads. This result demonstrates feasibility, not repeatability.
