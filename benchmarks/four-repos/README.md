# Four live Deliberator runs

On 14 December 2026 I used Deliberator as an operator in four new Git repositories containing working software. Each received one feature request. Deliberator used live Astra 6.3 and Luna 6 calls through the Codex app server. I answered discovery questions, reviewed the specifications and blueprints, approved implementation, and investigated blockers. Deliberator made all product edits.

## What was measured

| Project | Verified | Calls | Tokens | Cached input | Est. USD | Elapsed | Active | Stops |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Perl CLI | 4/4 + final | 46 | 373,311 | 36,224 | 1.7541 | 12:55 | 7:19 | 2 |
| Node monorepo | 4/4 + final | 49 | 433,523 | 46,336 | 2.0006 | 15:30 | 9:09 | 3 |
| Python library | 4/4 + final | 79 | 632,725 | 31,104 | 3.1235 | 18:15 | 13:18 | 3 |
| Full stack | 6/6 + final | 75 | 4,549,864 | 3,504,640 | 5.5656 | 33:09 | 28:11 | 7 |

Elapsed and active times use minutes and seconds. Stops count recorded implementation blocks after approval. Several interactions can be needed to resolve one block.

Across 249 calls the four sessions reported **5,989,423 tokens** including **3,618,304 cached input tokens**, an estimated **$12.4438** and **0 reported compactions**. Browser verification used 3,974,887 tokens across 17 calls, 87.4% of the full-stack total. It accounted for $1.8087 of the full-stack estimate. Total tokens across repeated requests are different from the amount of context needed at once. The largest peak in the usage records was 26,960 tokens.

[Call records](calls.csv) give timings relative to each first prompt. Tokens include cached input. The dollar amounts are Deliberator’s API-equivalent estimates from its built-in rate table, not a bill. Wall time runs through the recorded completion event including operator delays, restarting Deliberator with fixes, and retries. Active time merges overlapping model-call intervals within a run. The four runs overlapped. Separate operator work, external checks and two additional readback experiments (10,587 tokens, about $0.0008) are excluded from model totals.

These are small, purpose-built repositories. This exercise measures recovery across a changing version, starting at b5c370f. It does not establish a performance improvement over that version or predict behavior on a production monorepo. The runs used different numbers of requirements. The browser case also had more interactions and failure checks.

## Where the agents needed help

Each run needed intervention after plan approval. The operator recovered the starting revisions in separate directories and matched all eight file hashes to the planning records. No session state was edited. Deliberator resumed the saved projects after fixes. Routine approvals and answers to discovery questions are separate from post-approval intervention.

* **Perl CLI** — A new flag was initially described as existing behavior. The editor produced invalid Perl and automated verification caught it. Original evidence and a direct command retry were needed. The final script passed 12 exact-output calls covering negative, repeated, single and mixed values with and without the flag.
* **Node monorepo** — A discovery readback drifted into document generation. Nested process launches produced misleading results. The operator resumed verification and approved a temporary original-version replay for FINAL. The independent check exercised both programs, flag position, whitespace, casing, missing input and the untouched shared module.
* **Python library** — Scope verification repeatedly sought original evidence. The manager sent a docstring change back for correction. The operator clarified which files the audit must include. Direct public calls checked normalization, exact prefix preservation, positional and keyword input, empty strings and unchanged exports.
* **Full stack** — A local preview was classified as external. The operator supplied original browser evidence, restarted verification after a rejected tab operation, and independently exercised database failure and recovery in a disposable copy. The operator also supplied evidence of interrupted requests, late responses, ignored verification files and a byte-for-byte database comparison with an independently seeded original. The live database modification time preceded the first prompt. No pre-edit database hash was recorded. The app uses HTML and JavaScript, a Python HTTP server, and SQLite. The suite checks actual Chrome requests and layout, changing data, failed requests and reordered responses.

## Scope of the fixes

The fixes separate discovery answers from navigation, pass digest-matched original source and observations to agents, and let the verifier run multiple approved commands directly. Planning distinguishes a configured loopback preview from a remote dependency. It also asks reviewers to identify a feasible way to exercise required failures. The completion report records interruptions separately from the authorized mode.

The operator still supplied exceptional browser evidence. The delayed response and database failure checks in this directory are independent tests. Deliberator does not automatically create those fixtures for arbitrary applications. Browser verification was the largest source of tokens. A useful next experiment is to plan reusable browser scenarios with explicit timing and failure controls and measure a new run without operator recovery.

## Replay the finished products locally

Use Node 24, Perl, Python 3, Git, the installed project dependencies including Playwright, and Chrome. Set CHROME to the executable if it differs from /usr/bin/google-chrome. Use spare loopback ports 39147 and 39148. The test servers reseed their disposable databases on startup.

From the Deliberator repository root run

```bash
export DELIBERATOR_ROOT="$PWD"
d="$PWD/benchmarks/four-repos"
work=$(python3 -B "$d/prepare.py") || exit 1
cd "$work" || exit 1
for i in cli mono library web; do git -C "$i" apply "$d/$i.patch" || exit 1; done
python3 -B "$d/serve.py" --check
```

For a new live run omit the patch step. In each new repository use a separate DELIBERATOR_HOME, run `node "$DELIBERATOR_ROOT/src/main.ts"` and supply the matching prompt from the parent directory. For web, start the servers first with `python3 -B "$d/serve.py"` in the generated directory and set DELIBERATOR_PREVIEW_URL to http://127.0.0.1:39147/. Confirm what changes and what stays the same, then review the generated documents, plan and permissions before starting. Future model outputs and usage will vary.
