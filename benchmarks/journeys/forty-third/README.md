# Chapter House • run 43

**Post-approval cost passed. Time missed.** Controller 76fbe65 used real agents with a fresh fixture, tree `50c3317582f3c59dc39032e6e4252a3445346a32` and the four project checks. The [inputs](inputs.txt) follow [run 40](../fortieth/README.md) with one additional planning retry and confirmation before permission questions. A driver entered the first nine at matching prompts. The operator reviewed the recap and documents, retried planning for an outstanding overlap case, granted workspace-write and local-server, then authorized the plan. No intervention after approval.

| Approval through FINAL | Tokens | Estimated API equivalent | Elapsed |
|---|---:|---:|---:|
| Run 40 | 976,336 | $4.2070 | 35m55s |
| Run 43 | 724,728 | $2.8853 | 21m04s |
| Reduction | 25.8% | 31.4% | 41.4% |

Time includes original observations, edits, verification, corrections and independent model review. Run 43 authorization was 824,699 ms after the reference epoch of the [calls](calls.csv), ending at 2,088,669 ms. Run 40 authorization was approximately 787 s. Separate operator audit time is excluded. Prices use configured rates. Different generated plans and model variability limit causal attribution.

Discovery through planning used 487,422 tokens and $2.7224 in 13m45s. Overall 58 calls used 1,212,150 tokens and $5.6077 in 34m49s with zero compactions. [Handoffs](handoffs.csv) cover the full run. Execution used 34 calls, including 13 reviews costing $2.8309. FINAL alone took about 8m05s including 191s drafting a new verifier. The reviewer required proof of loaded empty history and the pending controls before abort. Luna corrected the checks.

All eight outcomes and fresh FINAL passed. See [reviews](reviews.json), [originals](originals.json), [required fields](fields.json) and [shared observations](BEHAVIOUR.md). The [patch](feature.patch.gz) changed only the three allowed files. An outside replay on a separate clean tree during FINAL used the byte-identical completed patch. Original comparisons and all six groups matched the run 38 reference including [browser replay](replay.txt), [API](backend-parity.txt), [preservation](preservation.txt), [follow-up](followup.txt), [pending](pending43.txt) and [concurrent requests](independent.txt).
