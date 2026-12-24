# Chapter House • run 84

**Blocked at 0/8. No completed measurement.** Fresh tree 50c3317582f3c59dc39032e6e4252a3445346a32 and controller 5b9f91d. The plan required one retry. No post-approval intervention. The partial patch contains two UI files only. Neither FINAL nor the independent audit ran.

[Calls](calls.csv) measured from first prompt. Approval at 1,129,207 ms. The controller blocked at 1,281,262 ms. Post-approval 7 calls used 102,899 tokens and $0.015533 in 2m32s. Before approval 30 calls used 668,873 tokens and $4.333497. Combined 37 calls used 771,772 tokens and $4.349030. All calls priced and no reported compactions. These partial figures do not represent savings against completed runs.

R-003 required the original availability after approval. The API returned an integer from its SQLite query. The generated test expected a Boolean and failed strict comparison. Independent UI work progressed but the backend edit remained gated.

```text
"Atlas reserved" actual 0 != expected false
```
