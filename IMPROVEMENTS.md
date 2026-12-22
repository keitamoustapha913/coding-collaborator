# How Deliberator hands work between agents

The goal is to spend less time and money rediscovering decisions while keeping the same standard for a finished feature. You still approve the plan. Deliberator chooses the agents and handles retries automatically.

## What changes for you

| Change | Expected benefit |
| --- | --- |
| Astra records decisions once during planning, including the reason and the requirements they affect. | Separate agents can follow the same design. A group of tasks receives one copy of each shared decision. |
| Luna reads the relevant files and asks Astra about a specific unresolved choice when needed. | Astra can answer using a few checked excerpts. The editor gets concrete instructions without having to reconstruct the whole conversation. |
| A separate Luna reviewer checks routine results. Astra handles flagged risks, uncertain reviews, browser integration and the final journey. | Routine work can cost less. A reviewer still needs evidence that the feature works. Unresolved problems go to the project manager. |
| Deliberator checks that files still match a verified finding before passing it on. | A change can reopen affected work while unrelated results stay valid. |
| Each plan has a local KNOWLEDGE.md with links to the plan, checks and progress. | You can follow a requirement back to the conversation and see decisions, findings, failed checks and their follow-up. |

## After Chapter House run 39

- A sketch shows the arrangement. A required size belongs in the agreed text. Both documents label the drawing widths as illustrative, and the structured agent handoff leaves out drawing weights.
- A proposed change to a previously verified behavior gets its own planning question. You see the old outcome, the replacement requirement and the reason. Project checks in `.deliberator/regressions.json` remain mandatory.
- For independent checks, Deliberator supplies twelve named slots and assembles the script from shared setup and the occupied slots. Several observations can use one scenario. Original comparisons keep their original identifiers.
- Planning and review look for immediate feedback, recovery, retries and conflicting actions where the requirements call for them. Each project check needs evidence from its task. FINAL gives explicit replays priority and adds project checks within the 24-example and 12,000-character limits. The verification plan lists any checks reviewed only on their owning task.
- Completion checks every reviewed acceptance record against the current task revision, scripts and observations. Missing or changed evidence reopens the affected checks and their dependents. Resuming an older plan without these records may require a fresh verification.

The new Chapter House fixture adds two conflict scenarios. A fresh agent run is needed to measure cost, speed and autonomy under the expanded checks.

## A calculator example

The plan gave ten math functions a common rule for handling invalid numbers. The agent connecting those functions to the calculator received the relevant rule and the verified findings from the individual functions.

One check failed because it expected positive zero when rounding −0.5. JavaScript gives negative zero in this case. Astra diagnosed the check, Luna revised it and the reviewer accepted the new evidence. The calculator’s rounding code stayed unchanged. The other functions continued through review.

The agents share written instructions and verified results. This cannot guarantee that Luna will make every choice Astra would make. Deliberator checks the result against the approved requirement before marking it complete.

## What the replay uncovered

The first scripted browser check switched to an interactive agent. That agent exercised the calculator but could not confirm the exact colors and document width. Deliberator correctly kept the requirement open. I requested a verification retry through the manager. The editor found no change was needed. Astra then wrote a walkthrough with 220 clicks and 124 checkpoints, including the layout checks. The reviewer confirmed that both panel states preserved the original keypad and display, and that neither caused horizontal overflow at 1280 × 720.

That experience led to three further changes.

- **Prepare reusable checks once.** Astra now designs browser scripts that will be repeated for final approval. Luna handles routine walkthroughs. If a button goes missing partway through a script, Deliberator keeps the earlier observations and reports the missing label. The original fallback did not record its trigger, so we cannot tell whether a missing label caused it.
- **Resume at the blocked step.** A verification retry after missing tool access returns to verification. This avoids paying for another investigation and editor call when no product change was requested.
- **Count repeated context accurately.** An interactive browser call accumulated 1,112,756 tokens over 32 usage updates, including 1,052,032 cached input tokens. Its largest reported request was 48,452 tokens. The estimator now distinguishes cumulative input from the size of one request when the model’s context window establishes that each request fits the recorded rate.

The replay includes the original fallback and retry. The later routing, recovery and reporting changes were tested separately. Their effect on a fresh full run remains unmeasured.

## Calculator results

The replay started with the saved specification and blueprint from run four and a fresh copy of the original calculator. Both columns cover the first planning investigation through the end of final review, including approval pauses and retries. The earlier conversation and document generation are excluded. Both runs involved a clarification, so elapsed time includes some human or operator delay.

| Measure | Run four | Replay |
| --- | ---: | ---: |
| Requirements accepted | 11 of 11 | 11 of 11 |
| Final browser review | Passed | Passed |
| Estimated API cost | $1.66 | $1.17 |
| Reported tokens including cached input | 261,019 | 1,424,945 |
| Elapsed time | 5 min 25 s | 13 min 50 s |
| Astra calls | 13 | 8 |
| Largest reported request in tokens | 19,928 | 48,452 |
| Observed context compactions | 0 | 0 |

**The replay cost about 30% less, used 5.46 times as many tokens and took 8 minutes 25 seconds longer.** The interactive browser fallback alone accounted for 78% of all reported tokens. Repeated cached input was inexpensive under the project's pricing table. Estimates apply the same recorded rates to both runs and do not represent subscription charges. One comparison cannot establish average savings.

Independent checks passed for 55 function cases and an offline desktop browser session with no external requests or page errors. Against each of the four earlier calculators, all 5,180 numerical comparisons matched exactly, including signed zero and NaN. The display, visible button order and overflow state also matched in 123 desktop states across 18 sequences per version. These checks cover the tested behaviors and desktop layouts only.

## Follow-up experiments after correcting browser verification

Both follow-ups started with the same original calculator and the saved, approved specification and blueprint. Timing starts at project inventory and ends when the final reviewer finishes. It includes approvals, pauses, repairs and repeated checks. Reported tokens include cached input. The dollar amounts are API-equivalent estimates from Deliberator’s recorded price table.

### Changes to the workflow

1. A supported browser walkthrough now reports missing or ambiguous controls, incomplete scripts and tool interruptions. It cannot silently switch to a long interactive session once script design begins.
2. After an independent diagnosis confirms a product defect, Deliberator can run the same steps once on the repaired version, starting on a fresh page. The reviewer must still check the new observations. A faulty test needs a corrected procedure.
3. Integration instructions now ask the agent to compare the original behavior with the new behavior, including recovery from errors. If a separate check finds a discrepancy after completion, the existing resolve action can reopen just the affected requirement and its dependents. The controller checks the report before editing.

### First follow-up, including repairs

The automated browser check caught a scientific error that disappeared when the user entered a digit. The repair made all errors persist until clear. That broke recovery from ordinary division by zero. The initial workflow marked the work complete after 6 min 23 s and 291,615 tokens, but the independent comparison showed this remaining difference. That intermediate result is excluded from successful builds.

I reported the discrepancy through Deliberator. It reproduced the failure, kept ten unrelated approvals, and corrected the interface. It reused 253 clicks across 120 checkpoints after the edit, then repeated them on a fresh page for final review. The full run took **9 min 59 s, 400,743 tokens and an estimated $1.85**. That is 72% fewer tokens and 28% less elapsed time than the previous replay. Estimated cost rose 59% because the previous run contained over a million inexpensive cached inputs and the repairs required more specialist calls.

The changes to recovery instructions, reopening and reusing a failed procedure were added during this experiment. The second follow-up uses them from the start.

### Second follow-up, all workflow changes active

The reviewer found that the Round label took 57 pixels inside a 55-pixel key. The editor adjusted the scientific key font. Chrome then measured 55 pixels for both the content and the button. The first planned review finished in 7 min 22 s, but the independent recovery comparison found the same division-by-zero difference. I used the same reporting path to supply that example. The controller reproduced it, retained the ten math approvals and replayed the new check after repair.

**What still needs work.** Both builds needed the independent comparison to expose the same gap in the planned examples. The earlier calculator treated division by zero differently from an invalid scientific operation. A more precise acceptance check in this project's saved documents would show both situations side by side. The original documents were left unchanged to keep the comparison consistent. The package includes a separate recovery test for this calculator.

### Quality and measurement

The final versions each passed 55 direct function checks, an offline Chrome check, and exact comparisons against five earlier versions. Each comparison covered 5,180 numerical inputs and 123 browser states across 18 sequences. An additional 47 states checked recovery against the original reference. These are desktop observations, with a one-pixel tolerance for button layout rounding. Deliberator passed TypeScript validation and all 113 automated tests.

The full measurements include reopened work, including any time between the first completion and the report of the discrepancy. Independent local comparisons used no model calls. Costs are estimates for Deliberator agent use only. Separate development work on Deliberator and model use in this chat are outside that measurement.

| Planning through verified completion | Elapsed | Reported tokens | Browser verifier tokens | Estimated USD | Compactions |
| --- | ---: | ---: | ---: | ---: | ---: |
| Run 4 | 5m 25s | 261,019 | 17,053 | $1.66 | 0 |
| Previous replay | 13m 50s | 1,424,945 | 1,148,003 | $1.17 | 0 |
| First follow-up | 9m 59s | 400,743 | 54,660 | $1.85 | 0 |
| Second follow-up | 11m 09s | 419,306 | 57,389 | $1.94 | 0 |

The second follow-up finished its fresh-page final replay with 245 clicks and 125 checkpoints. Browser verifier token use fell 95% against the previous replay. The full workflow used 71% fewer tokens and finished 2 min 41 s sooner. The estimated cost increased 67% using unrounded figures. Neither follow-up beat run four on time or total token use. The main remaining expense was repeating specialist calls after defects and missing acceptance examples.

## Independent acceptance checks and direct repairs

The plan reviewer now supplies concrete examples before implementation. Each task has a new outcome to demonstrate, and tasks that modify existing files must also identify behavior to preserve. The examples appear in the implementation plan and go to the agents handling that task. A reviewer must supply an observation for each example. The controller checks that the entries are present. The reviewer still judges whether the observations prove the intended result.

This time the plan independently identified the calculator's two different recovery paths. The first interface edit passed the 47 recovery comparisons, including division by zero. No calculator-specific rule was added to Deliberator. The browser check caught a different defect when squaring an unfinished expression. The application reran the original procedure after the repair and verified the result independently. The final script contains 285 clicks and 178 checkpoints.

### Where extra time went

- A planning attempt timed out with no usage report from the last call. A new review can now retry one interruption with the same plan.
- Eight generated checks stopped before loading the product. The workflow recovered by regenerating them. I clarified the author's role and added an early check for unconditional exceptions. The eight checks all ran successfully in a separate live test of the revised instructions.
- The first direct edit did not meet the controller's restrictions and fell back to investigation. I changed the editor response to contain just replacement text. The controller supplies the reviewed path and exact original text. In a separate live test using the saved failing code and observation, the new editor step took 3.2 seconds, produced the same file byte for byte and passed independent checks. This time excludes diagnosis and verification.

The manager receives costs and metering coverage by role. The controller compares estimates for eligible editors on local repairs. It requires the same evidence and independent review whichever model is selected. Complex, ambiguous or stale repairs still need investigation.

### Measured results with the same saved calculator documents

| Run | Time | Tokens | Browser verifier tokens | Estimated API cost |
| --- | ---: | ---: | ---: | ---: |
| Previous completed build | 11m 09s | 419,306 | 57,389 | $1.94 |
| New completed build | 9m 49s | 502,479 | 19,136 | $2.63 |

The completed run was 80 seconds faster. Browser verification used 67% fewer tokens, but total tokens rose 20% and estimated cost rose 35%. This run included the extra diagnoses and investigation. There were no observed context compactions. All 11 outcomes and FINAL passed. The desktop comparison matched 5,180 numerical inputs and 123 browser states per reference, plus the 47 additional recovery states. TypeScript validation and all 120 automated tests passed.

From the very first planning attempt, including the timeout and restart, elapsed time was 13m 01s. Known usage across both attempts was 528,382 tokens and approximately $2.83, plus the unmetered timeout. The follow-up verifier and direct repair tests are separate from both measurements. Neither the original requirements conversation nor document generation was repeated. No claim of a net cost reduction is supported by this run.

## Reducing repeated corrections

- The planner revises the assignments and sections named in the review. The controller rejects edits outside that scope and checks the full merged plan again.
- Simple standalone checks can go to Luna for diagnosis. Matching script errors can share one diagnosis when the reviewer confirms a check-writing mistake. Product defects and approvals stay separate. Compatible first corrections can be grouped, up to four tasks per request.
- When a change has a unique location in a large file, the editor can receive nearby source with the instructions. Ambiguous changes need more context. The previous finding travels with the correction so the next agent knows what went wrong.
- The controller flags repeated calls and tracks cumulative usage with the number of calls priced. Monitoring uses the existing log without a model call or a user-supplied budget.

### What the calculator trial exposed

The planner fixed the integration assignment and final journey in about 25 seconds. The original draft took 48 seconds. The correction still used 16,081 tokens compared with 15,874 for the original draft. It saved generation time in this example, while the review still needed the overall project context.

Four tasks had a correct set of numbers but the review returned multiple entries for a single example. Repeating verification and escalating the report consumed 17 extra calls, 136,801 tokens, about 118 seconds and an estimated $0.92. No calculator edit was needed for those four tasks.

I changed the response format while the build was running. The reviewer now gets a named field for each example, even when that example includes several numbers. If an initial approval has incomplete reporting, Deliberator can request the report again using the same evidence while the files are unchanged. A missing result still prevents approval.

The running process kept its earlier reporting format. A separate live replay with the first observations for all four tasks returned four valid reviews together in one Luna call, using 8,703 tokens in 11 seconds at an estimated $0.0011. That replay checked reporting only. It is excluded from the build totals and does not establish the duration or cost of another full build.

### Completed build comparison

Both runs started with the same saved specification and blueprint and the original calculator. Times run from the first inventory call through final review, including retries. The requirements conversation and document generation are excluded. Costs are API estimates from the local rate table.

| Build | Elapsed | Calls | Total tokens | Cached input | Estimated cost | Compactions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Previous | 9m 49s | 45 | 502,479 | 19,584 | $2.63 | 0 |
| This trial | 8m 51s | 36 | 403,252 | 4,096 | $2.21 | 0 |

This trial finished 58 seconds sooner with 19.7% fewer tokens and 15.8% lower estimated cost. All 36 calls were priced. These are individual runs, so task variability and the different defects encountered can also affect the difference.

All 11 outcomes passed review. The final replay passed 149 checkpoints across 277 clicks on a fresh page. Independent checks matched 5,180 numerical inputs and 123 desktop states per reference across seven earlier versions, plus 47 recovery states against the original reference. The offline checks and desktop button fit passed. TypeScript validation and all 129 automated tests passed.

## Following up on incomplete reviews

The first review retry now works even if the task previously had a different correction. A second malformed approval goes to the manager. A retry in that state reuses the successful observation after checking the current file signature. A real rejection clears the report-only marker and still requires fresh evidence. New tests exercise both branches.

### Calculator results by stage

The comparison starts from the same saved specification and blueprint. The ten independent functions used three groups of edits, checks and reviews. All passed on the first attempt. The four functions that previously triggered the reporting loop were verified together and reviewed together. No manager intervention was needed for these ten outcomes.

| Ten independent functions only | Calls | Tokens | Elapsed | Estimated API cost |
| --- | ---: | ---: | ---: | ---: |
| Previous | 26 | 233,442 | 160 s | $0.9343 |
| Current | 9 | 97,455 | 46 s | $0.0114 |

Integration cost more. The reviewer found that scientific buttons could change an ordinary arithmetic error. After an edit, the original browser procedure ran again without the new button sequence. This led to a new walkthrough and review. For future repairs, the workflow now requires the reviewer to explicitly confirm that the recorded procedure exercises the defect and all necessary checks before reusing it. It always runs the steps again against the changed app.

An independent comparison also caught a difference after the built-in checks passed. The calculator used raw numbers instead of the existing display formatter. The next planning and integration instructions now ask for the existing representation and a distinguishing example when extending formatted output. The browser replay rule and formatting guidance were added during this trial. The trial does not measure their effect on a fresh build.

| Saved documents through review | Time | Calls | Tokens | Estimated API cost |
| --- | ---: | ---: | ---: | ---: |
| Previous completed build | 8m 51s | 36 | 403,252 | $2.21 |
| Initial approval, display mismatch outstanding | 10m 04s | 24 | 355,184 | $2.08 |
| Current build including correction | 15m 24s | 30 | 466,515 | $3.13 |

The last row includes the initial approval. I supplied the exact display mismatch through the normal discrepancy flow. Deliberator reproduced it, changed one line and reopened only integration and FINAL. This added six calls and 111,331 tokens. Integration through final review accounted for 289,119 tokens and about $2.37 overall. Fewer calls helped the independent tasks, but the complete build used 15.7% more tokens, cost 41.3% more and took 6m 33s longer than the previous build. All 30 calls were priced and no compactions were recorded. The next opportunity is catching output differences before the first full browser review.

All eleven outcomes and the fresh final replay passed, with 312 clicks and 175 checkpoints. Independent comparisons matched 5,180 numerical inputs and 123 browser states per reference across eight earlier versions, plus 47 recovery states. The offline checks, desktop button fit, TypeScript validation and all 131 automated tests passed.

## Planning integration and running reusable checks

The reviewer now prepares a contract for each edit with prerequisites. It records interfaces, file changes, behavior to preserve and an observable combined test. Luna checks current sources against that contract before handing the edit to the implementation agent. Conflicts can go to the specialist. Independent integration and final reviews stay with Astra.

The new VERIFICATION_PLAN.md report connects acceptance examples to task IDs, files, dependencies, notes and decisions. Runnable steps are attached when the actual interface is available. The controller tracks local HTML scripts and stylesheets, including their transitive imports. File changes reopen affected groups and their dependents. It retains unrelated approvals and always requires fresh results for reopened work. An approved sequence can be reused after a file change if the task and contract still match. A changed requirement, different dependencies, a correction or a faulty procedure prevents ordinary reuse. Continuous browser steps share state and therefore stay together.

A supported local button page can run a short check before full browser design. Generic scripts use the combined example in the same verification call. The interactive path is still available for other interfaces. Review packets remove duplicated results and avoid sending the same large edit twice. The detailed verification report keeps the full history.

### Calculator trial notes

I used the original pre-upgrade calculator and the same approved documents as the previous trial. The approved integration contract supplied 12 early checkpoints including formatted output, persistent errors, ordinary error recovery and subsequent arithmetic. All ten independent modules passed on their first attempts.

The first integration editor needed more source context. The running process escalated to the manager and repeated analysis. For future builds, small assigned files travel in full and an editor blocked on excerpts can receive the complete assigned write set once. A regression test checked that fallback without another analyst or manager call.

Independent layout measurement found a control needing 58 pixels with only 55 available. The reviewer also detected it and the repair reduced the label size. I tested the new optional label fit check separately using real Playwright MCP. It caught the same overflow before full walkthrough design and passed against the repaired app. The run also uncovered an ignored out-of-range operand. After repair an independent Chrome test entered 309 consecutive digits, verified all of them on screen and checked error persistence, panel toggling and clearing. These application-specific examples live in the calculator benchmark.

The early label fit check, complete-file fallback, HTML import tracking and shorter correction messages were added during the running build. The numbers include the original delays. A future complete run would be needed to isolate their effects.

### Measured results from inventory through final review

| Metric | Previous | Current |
| --- | ---: | ---: |
| Elapsed | 15m 24s | 13m 40s |
| Calls | 30 | 28 |
| Tokens | 466,515 | 456,455 |
| Estimated API cost | $3.12607 | $2.08736 |
| Integration through final tokens | 289,119 | 311,917 |
| Integration through final cost | $2.37219 | $1.64337 |
| Integration through final elapsed | 12m 16s | 10m 53s |
| Browser design and tool tokens | 79,989 | 67,098 |
| Browser design calls | 4 | 3 |
| Observed compactions | 0 | 0 |

The full run was 104 seconds faster and 33.2% cheaper on the configured API rate estimates. Total tokens decreased 2.2%. Integration through final review used 7.9% more tokens, despite costing 30.7% less. All 28 calls were priced. Planning took three calls and 47,986 tokens. The ten independent functions used nine calls and 96,552 tokens. Browser design is a subset of integration. Timings include the planning handoff and retries. The requirements conversation was not repeated. The two trials encountered different issues and exercised different browser journeys, so these differences are observations from individual runs.

All eleven requirements and FINAL passed. The fresh browser replay used 576 real clicks and 148 checkpoints. All nine earlier reference versions matched on 5,180 numerical inputs and 123 browser states per reference. The separate 47 recovery states, label fit, offline checks and 309-digit case passed. TypeScript validation and all 137 automated tests passed. The target of five to seven minutes and 180,000 to 250,000 tokens remains unmet.

## Component knowledge, targeted corrections and isolated browser scenarios

The controller now writes a component map, checks the planned file fingerprints and the current verified revisions of prerequisites, and prepares eligible integration edits directly from the saved contract. A changed input, missing decision or blocked handoff triggers investigation. A reviewer can issue an exact correction ticket. A unique match, correct file revision, limited write scope and a fresh verification are required. The controller also tracks repeated calls, chooses the handoff size from accepted work in the same project and reports cost and context in PERFORMANCE.md. This benchmark started in a fresh folder, so the cross-session history had no training samples.

For approved local static pages, Playwright MCP handles initial inspection and early checks. Bundled Playwright executes named groups in independent, network-restricted browser contexts. Steps that depend on each other remain sequential. The controller compares every checkpoint, reports failures and keeps the raw evidence. An unchanged independent group can retain its reviewed observations on a later dependency-only change. The main journey and FINAL run fresh. The selective reuse path was exercised in tests. It was unnecessary during the live shared-file correction.

### What the live trial showed

The initial run used six calls for ten standalone outcomes. Integration skipped the analyst and used the reviewed contract. First approval took 5m 06s, 13 calls, 198,187 tokens and an estimated $1.01734. Independent testing then caught a regression on a single operand with 309 digits that the built-in checks had missed. All eight earlier measured builds passed that same check. I reported the failing sequence via Deliberator. It reproduced the failure, applied the exact reviewed replacement and reopened integration and FINAL while keeping the ten individual approvals.

A separate replay of the previous build’s exact 576 clicks and 148 checkpoints passed in 19.7 seconds in the new Playwright driver. The previous run logged 91.7 seconds between its final replay start and the request for review. The previous interval includes setup overhead. This focused test is separate from build totals.

The initial handoff did not explicitly require an input-conversion boundary example. I added that guidance during the run, plus a shorter exception report and a separate list of planned steps after a failed checkpoint. The latter helps reviewers judge whether the recorded procedure covers the fix. Their effect on a future fresh build has not been measured.

### Comparable completed builds

Each row starts at planning inventory from the same saved specification and blueprint. Elapsed times include approval pauses and retries through final review. The earlier conversation, document creation, work on Deliberator itself and independent quality probes are excluded. API estimates use the project's recorded rates. They are not subscription charges.

| Build | Elapsed | Calls | Tokens | Estimated USD | Label fit and long input |
| --- | ---: | ---: | ---: | ---: | --- |
| Run 4 | 5m 25s | 21 | 261,019 | $1.66 | Pass |
| Knowledge replay | 13m 50s | 25 | 1,424,945 | $1.17 | Pass |
| First follow-up | 9m 59s | 27 | 400,743 | $1.85 | Pass |
| Second follow-up | 11m 09s | 27 | 419,306 | $1.94 | Pass |
| Acceptance | 9m 49s | 45 | 502,479 | $2.63 | Pass |
| Efficiency | 8m 51s | 36 | 403,252 | $2.21 | Pass |
| Reporting | 15m 24s | 30 | 466,515 | $3.13 | Pass |
| Integration contract | 13m 40s | 28 | 456,455 | $2.09 | Pass |
| Isolated scenarios, corrected | **8m 31s** | **18** | **321,795** | **$2.20** | **Pass** |

The corrected build used 29.5% fewer tokens and finished 37.7% faster than the preceding run. Estimated cost rose 5.4% on the unrounded figures. Run 4 still used fewer tokens, took less time and cost less. The latest result misses the target range on all three measures. Runs included different failures and walkthroughs, so this is not a controlled estimate of average savings.

Integration through final review fell from 311,917 to 197,401 tokens. The five additional calls after first approval used 123,608 tokens and an estimated $1.18208. All five were specialist calls covering walkthrough design, diagnosis and review. The exact edit itself required no model. Browser design used 71,041 tokens across three calls. The final replay of 589 clicks and 156 checkpoints in five scenarios took 11.7 seconds before review. No compactions were observed. One more change after the trial keeps the entire failed browser log out of the follow-up correction prompt when a clear diagnosis and correction are available.

All eleven requirements and FINAL passed. The calculator matched ten saved versions on 5,180 numerical inputs and 123 browser states per reference. The 47 recovery states, offline checks, label fit within the one-pixel tolerance and 309-digit case passed. The table's two comparison checks were rerun on each of the eight previous measured apps. TypeScript validation and 143 tests passed. After the last reporting refinements, 36 focused tests passed again.

## Smaller corrections after completion

Deliberator now saves each reviewed procedure with its contract, revision and file fingerprint. A discrepancy reopens its outcome and downstream outcomes. The controller replays approved checks before asking for a new example. A supported fresh-page report can supply the exact controls and expected display directly. If interpretation is needed, a short request asks for one independent example. The controller keeps the old steps and appends the reviewed addition.

For an eligible local repair, Luna receives the report, relevant source, actual mismatch, acceptance examples and decisions. An uncertain or broader diagnosis goes to Astra with the full source scope. A precise replacement still needs a matching snapshot and unique anchor. The next review receives the earlier verdict, file comparison, current evidence and any correction. A downstream reviewer sees the repaired prerequisite's approval. FINAL runs all browser groups again under a separate review.

### Calculator correction trials

I used independent copies of the completed eleven-outcome calculator and its approved session. I injected one defect per copy and sent a report through the normal delivery controller. Each row includes retries from the report to final approval. Some copies ran concurrently. Times reflect local load and model latency. Costs use the application's standard API estimates, including reported cached input. The older repair started with different coverage, so its figures provide context for the individual trials.

| Report | Calls | Tokens | Estimated USD | Elapsed | Fresh final replay |
| --- | ---: | ---: | ---: | ---: | --- |
| Earlier long-input correction | 5 | 123,608 | 1.18208 | ~205 s | 589 clicks, 156 checkpoints |
| Same long-input fault with approved coverage | 5 | 96,287 | 0.34569 | 121 s | 589 clicks, 156 checkpoints |
| Dropped digit with missing coverage | 4 | 72,941 | 0.33104 | 100 s | 593 clicks, 157 checkpoints |
| Rounding module and dependent browser outcome | 4 | 56,218 | 0.17668 | 76 s | 589 clicks, 156 checkpoints |

The latest long-input run used 22% fewer tokens and cost about 71% less than the earlier correction. Its five calls included a second review to fill in missing acceptance evidence. The dropped-digit run used the exact reported sequence without a model call to design the check. The rounding run reopened only the module, dependent interface and FINAL.

Each trial produced a failing check before the edit, passed fresh outcome and final reviews, and restored all eleven source files byte for byte. Independent comparisons matched 5,180 numerical inputs and 170 desktop states per copy, including error recovery. Label fit and long input passed. No compactions were reported. Independent comparisons ran separately from the timed workflow.

### What the retries exposed

- An early long-input repair restored identical files and reused previous evidence for the failed example. The reviewer caught it. Corrections now rerun all affected browser groups. That development trial took 129 seconds, 123,767 tokens and $0.69419. Another replay took 95 seconds, 71,309 tokens and $0.32102.
- The first rounding run took 158 seconds, 126,731 tokens and $0.58281. The downstream reviewer requested FINAL evidence too early. In another trial I stopped a proposed unrelated decimal-entry change before editing. The handoff now distinguishes current and later checks. A dispute over a preserved result goes to independent review before another edit.
- The first missing-example trial took 113 seconds, 74,682 tokens and $0.31352. On a repeat, the model returned an invalid example and later substituted a different input. Review and manager intervention eventually recovered the exact sequence. Including the pause and resume, that trial took 248 seconds, 149,300 tokens and $0.77886. This led to the literal recipe path and stricter handling of passing examples that missed the reported problem.

The three latest completed trials totaled 225,446 tokens and $0.85341. Across all nine development trials, including the stopped one, 50 recorded calls totaled 816,067 tokens and an estimated $3.61938. The trials used successive revisions during development. Broader natural-language reports still depend on model interpretation. The live trials cover this local desktop calculator only.

## Faster diagnosis, browser replay and review

### Results for the same three reported defects

I repeated the previous correction benchmark on fresh copies of the approved calculator. Each trial starts when the controller receives the report and ends after the separate FINAL review. Costs are API estimates from recorded token usage. The old and new timings include model latency. Some trials overlapped. Sums of individual durations describe the work across three repairs.

| Repair | Earlier tokens | New tokens | Earlier USD | New USD | Earlier time | New time | New calls |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Recurring long-input defect | 96,287 | 24,283 | 0.34569 | 0.09879 | 121 s | 33 s | 2 |
| Dropped digit, new example | 72,941 | 34,574 | 0.33104 | 0.10367 | 100 s | 38 s | 3 |
| Rounding and its dependents | 56,218 | 38,183 | 0.17668 | 0.21380 | 76 s | 44 s | 4 |
| Total | 225,446 | 97,040 | 0.85341 | 0.41626 | 297 s | 115 s | 9 |

The three repairs together used 57% fewer tokens, cost an estimated 51% less and took 61% less time. Rounding exceeded both the 35,000-token and $0.15 goals. Its cost increased by about $0.037. Luna repeatedly flagged ambiguous downstream examples, including a period that could mean sentence punctuation or a literal displayed decimal point. The final routing choice sends a linked replay with a reviewed prerequisite directly to Astra at low reasoning. Astra at medium reasoning still reviews FINAL. This removed a duplicate review in the measured run. In development the same repair with Luna at high reasoning followed by specialist escalation used 63,322 tokens and $0.31585.

### Where the savings came from

- A repeated failure with a matching previous edit can skip diagnosis when the controller verifies that the unique replacement restores every watched file to the approved fingerprint. A new one-line change to a standalone file needs independent confirmation against the actual failure.
- If only the reported fresh-page recipe fails, Luna diagnoses the isolated example. A broader linked browser failure goes directly to Astra. An uncertain finding or unsafe edit scope triggers further investigation.
- The driver starts the longest independent scenarios first, with up to six separate contexts. Playwright MCP checks the preview. The local Playwright driver runs the early check on a dedicated page before opening the full suite. Real pointer clicks require a valid hit target and a browser-confirmed event. The ordinary locator handles blocked or disabled targets.
- When the restored files and fresh observations match, the controller sends the reviewer a shorter comparison. It separates the starting display, button sequence and actual resulting display. Resource completion order can vary. Resource statuses, script order, layouts and visible output must match. A discrepancy or incomplete review returns to the full evidence path.

Recorded browser phases, measured from execution start to scenario counts, totaled 52.3 to 11.1 seconds for the recurring defect, 54.0 to 12.8 seconds for the dropped digit and 32.4 to 6.6 seconds for rounding. The earlier dropped-digit phase includes generating the missing example. Final replays alone took 2.9 to 4.3 seconds, previously about 12 seconds.

### Verification and limits

All three trials recorded failure before editing, passed independent final review and restored the eleven original source files byte for byte. All eleven requirements finished approved. Final verification executed 589 clicks and 156 checkpoints in the original five groups, or 593 clicks and 157 checkpoints in six groups for the additional example. The audit checked that no group reused a prior result. Separate browser and numerical comparisons matched 170 desktop states and 5,180 inputs per copy. Label fit and long-input recovery passed. There were no reported compactions.

The figures cover isolated local desktop trials on one calculator. These are individual timings. They do not predict every project. Across 17 development trials on successive revisions, the correction workflow recorded 62 model calls, 748,797 tokens and an estimated $3.67815. The table uses the last completed run for each defect. The final routing change applies to the downstream case alone. The extra independent comparisons ran outside the timed workflow.

## Sharing checks and reducing review repetition

I replayed the saved calculator’s eleven requirement results and FINAL through the handoff builder. Each sample included the task ID, origin, action, expected result, acceptance examples, matching outcome, blueprint section and observation where available. This isolates those fields from source files, other instructions and model responses.

| Sampled fields | Before (UTF-8 bytes) | After (UTF-8 bytes) | Reduction |
|---|---:|---:|---:|
| Task descriptions and checks | 32,105 | 24,988 | 22.2% |
| Integration and FINAL browser observations | 34,592 | 22,080 | 36.2% |
| All twelve task and observation packets including JSON wrappers | 70,448 | 50,819 | 27.9% |

Both browser observations retained 98 checkpoints and 529 button presses each. Reconstructing their layout records produced exact matches. The replay used existing documents, so it measured no savings from generating a new blueprint with explicit specification references. These figures measure serialized bytes. Token usage, elapsed time and cost require a fresh live run.

## Replay and review after Chapter House Run 37

When one person starts an action and someone else changes the record, the first person can still be looking at an old screen. Planning now flags wording that suggests this risk or overlapping actions. The reviewer checks the approved requirements for the expected immediate result and the state after refresh. These hints can miss unusual phrasing. They never authorize a new product rule.

For checks that FINAL will run again, Luna receives a reminder to keep every working assertion in the repaired script. The reviewer must see the required results from the current attempt. The controller checks that the approved script and evidence can be replayed before releasing dependent work. FINAL still checks the combined size, environment and order and runs the script afresh.

If only evidence needs repair and the source files match, Deliberator reopens the source and tasks that depend on its findings. Tasks that only had to wait for the edit keep their approvals. Changes to files or the verification environment retain the broader recovery path.

Astra can carry explicit findings when a correction appends an isolated FINAL scenario. Every retained case needs matching fresh proof, including setup, code and output. The new scenario, changed results and product sources remain visible. Missing proof or disputed findings trigger full review.

An offline check of [Run 37](benchmarks/journeys/thirty-seventh/README.md) rejected the earlier combined evidence and accepted the later self-contained script. Simulating the same evidence-only recovery on its graph kept two more requirement approvals. These checks do not measure live token, cost or time savings.

## Recovery and evidence after Chapter House Run 38

If a project manager call times out, the controller sends one smaller request for that escalation. It includes the blocked task, outstanding issue, approved access and repair constraints. The manager can retry the same stage or ask for help. The usual cancellation, file freshness and escalation checks still apply. A second timeout stops that recovery.

When an edit would change protected runner setup, the rejection points to the original and proposed lines. For a recognized Python subprocess that runs a multiline child program, it identifies the child block where Luna can add assertions while preserving the launch command and expected output.

For supported Python checks with approved scratch space, Deliberator observes new SQLite connections to previously absent files inside that space. It checks which containing entries disappeared before controller cleanup. Only counts enter the evidence record. The observations are partial. Embedded scripts in separate interpreters, already existing databases, other database engines and interpreters without the relevant audit events may be invisible. A surviving parent directory leaves cleanup unconfirmed even if a nested file was removed. The reviewer must still establish which requests used which database. Bounded setup excerpts now include relevant late lines from the executed script, and fresh FINAL component runs keep their own readings.

The shared behaviour map distinguishes simple React state selectors from actions known to reload data. Related agents can see reload and wait examples from current reviewed browser checks. These are navigation hints. Each new check still has to observe the result. In particular, capture immediate feedback before refreshing and check the target record after another session changes it.

Replaying the saved Run 38 backend check produced the same output across 18 comparisons. All four observed SQLite files were in scratch directories that disappeared before controller cleanup. The saved repair conflict identified the child program at lines 39–46 and protected the launch at line 47. This targeted replay did not measure end-to-end autonomy, cost, token usage or elapsed time.
