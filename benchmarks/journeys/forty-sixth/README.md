# Chapter House • run 46

**Incomplete. 6/6 individual outcomes passed, FINAL stopped during preparation.** Controller 7dda054 used a clean tree `50c3317582f3c59dc39032e6e4252a3445346a32` with the four project regressions. [Inputs](inputs.txt) follow run 40 with one planning retry and confirmation. A driver supplied the first nine at matching prompts. The operator checked the recap, documents and scope, retried planning, granted workspace-write and local-server and confirmed execution. No intervention after approval. The operator exited at the resolution prompt.

| After approval | Calls | Tokens | Estimated API equivalent | Elapsed | Result |
|---|---:|---:|---:|---:|---|
| [45](../forty-fifth/README.md) | 36 | 652,835 | $2.3023 | 19m19s | Complete |
| 46 | 40 | ≥761,448 | ≥$2.8325 | 29m59s | Blocked |

The approval boundary is 1,085,357 ms after the [calls](calls.csv) epoch. Last response at 2,884,203 ms. Both 240-second timeouts count toward elapsed time but returned no token or price data. Cost target unproven. Discovery through planning used 622,599 tokens and $4.0123 in 18m05s. Overall 70 calls took 48m04s with 1,384,047 reported tokens and $6.8448 of estimated API usage at configured prices across 68 priced calls. No reported compactions. See [handoffs](handoffs.csv).

The early FINAL draft ran for 156 seconds alongside three requirement verifiers. It matched the current inputs after all prerequisite approvals. Preflight found missing comparison reporting. A repair conflicted with runner setup protection. A replacement timed out, another failed setup validation and the last timed out. The controller stopped at its escalation limit. The earlier inventory check also needed a correction for mismatched digest encodings. Time saved on drafting did not translate into a faster completed result.

The [patch](feature.patch.gz) changed only approved files. [Original readings](originals.json), [comparison fields](fields.json), [shared behavior](BEHAVIOUR.md) and [reviews](reviews.json) document partial verification. A separate clean replay used the byte-identical patch checked at stop. [API](backend-parity.txt), [preservation](preservation.txt), [follow-up](followup.txt), [browser](replay.txt), [pending](pending46.txt) and [concurrent requests](independent.txt) matched the run 38 reference. This does not substitute for fresh FINAL execution and review.
