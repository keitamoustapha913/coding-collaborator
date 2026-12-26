# Deliberator

Discuss a software idea with Codex in your terminal. Deliberator tracks decisions as you talk and can draft a specification and technical blueprint for people and coding agents.

## Start

The app needs Node.js 24.12 or newer and a signed-in Codex CLI. On Linux, both `node main.ts` and `./deliberator` can fall back to the Node runtime bundled with ChatGPT when your default Node is too old. Check with `codex login status` and use `codex login` if needed. The core app runs without installing packages. The optional local Playwright MCP provider is included with `npm ci`.

```sh
./deliberator
```

To discuss a different project, change to its directory and run `/absolute/path/to/deliberator`. The current directory identifies the project. Each line you submit is a turn. At `Queue ›`, you can submit a follow-up while a response is in progress. Deliberator processes queued messages in order. Wait for the full paths under “Documents saved” before opening a new revision. Ctrl+C cancels a running response.

| Command | Action |
| --- | --- |
| `/new` | Start fresh while keeping project and personal memory |
| `/resume` | Select a saved discussion by number, or press Enter to cancel |
| `/help` | Show examples and the local storage location |
| `/exit` | Close the app |
| `/permissions` | Choose permission behavior for this terminal |

## Permissions and automatic checks

Type `/permissions` and choose a number. The selection applies to this Deliberator process, including resumed discussions. It leaves the global Codex configuration alone.

1. **Ask for approval** is the default. Review additional verification access during planning. Approved edits stay within the plan’s file list.
2. **Approve for me** covers workspace writes by verification commands and local browser checks. Codex uses automatic review for eligible workspace agent requests. Deliberator still asks about broader network and provider grants.
3. **Full Access** requires a separate confirmation. Interactive verification agents still run read-only. Controller-run verification commands can write outside the project and use the internet without individual prompts. Use only with trusted projects. Codex policy and operating system limits still apply.
4. **Read Only** allows discussion and planning. Switch modes before starting or resuming implementation. Deliberator still saves its own session records and documents.

All modes keep the plan approval step. Changing modes never starts work. The controls above apply to Deliberator’s workflow. Verification commands run through the Codex app server. Switching modes does not grant administrator privileges or sign you in to services.

When the plan changes, matching permission approvals carry forward for the same project, documents, tasks and access scope. Additional access needs review. Deliberator checks the current folder and can test a local HTML entry directly using Playwright and Chrome or Chromium. It records file-based observations separately from HTTP checks. Explicit human checks and unsupported environments can still require your help. Resume an older proposed plan with `/resume` or say “check again” during planning to refresh local checks.

### Local browser verification

Planning probes local Chromium on a temporary page before any project code runs. For eligible standalone HTML projects, the plan identifies tasks sharing a direct HTML entry. After approval, Deliberator opens the local preview and file separately. Luna supplies browser test cases that run inside disposable Chromium pages. No test script runs as a Node program. The reviewer receives the actual case source, recorded page text, control states, layout, local resources and application readings. A successful script run still needs independent review.

If a browser case breaks, the project manager can request up to two targeted repairs while keeping the other cases. Reuse is limited to the same run and unchanged inputs. FINAL runs fresh browser cases. For small, fully indexed projects the controller also checks the changed files against approved writes. Playwright MCP writes temporary output outside the project. Named providers, external services, pinned replays and human checks retain their own verification paths.

## Try a conversation

1. “I want a local notes app. SQLite is decided. Tags are a possibility.”
2. “What assumptions am I making? Ask one question at a time.”
3. “Stay in critic mode. What would make us regret this decision?”
4. “What have we decided, and what is still open?”
5. “Generate a draft specification and blueprint. Leave unresolved issues visible.”

Adaptive mode combines Socratic questioning, advice and critique. Ask to stay in Socratic, advisor, critic or adaptive mode. Hybrid context allows relevant repository inspection. Say “Use repository mode” for grounded analysis or “Use conversational mode” to discuss supplied material only. The client requests a read-only Codex sandbox. Context selection is a conversational feature, not a filesystem isolation guarantee.

## From the first idea to both files

**Understand first, then execute efficiently within the approved scope.** The discussion retains earlier examples, questions and diagrams. The recap separates decisions from alternatives and consequences. Both document writers receive both sides of the discussion. Planning and independent review can check the original exchanges cited by the documents and active notes. Keeping this detail can increase token use before implementation.

After approval, each specialist receives the relevant work, linked decisions and checks. A different test in the blueprint travels with the requirement alongside its specification check. Reusing an earlier analysis or repeating a check should save work without changing what counts as success.

Deliberator restates new requests before acting. Reply **yes** to confirm the meaning, **no** to explain what it missed, or **cancel** to drop the request. You can also give a correction directly. The pending interpretation survives a restart. Read-only questions, navigation and answers to existing approval prompts do not need another round of confirmation. Confirming a change to the plan leaves implementation stopped. When you explicitly ask to start implementation, check the scope and confirm the start separately.

The line above the input shows your current step and the next action. The six steps are discussion, review, documents, planning, implementation and completion. Type **next** when you want to review the discussion. After saving both documents, Deliberator asks whether to plan implementation. Say **yes** to plan or **no** to keep talking. **What’s next?** repeats the current guidance. Navigation never grants access or starts implementation.

The app saves the next step in SQLite. Its discussion prompts focus on the goal, an example, scope and then open exploration. These are prompts to guide the discussion, not proof that your answers are complete. Ask for drafts whenever ready.

1. Say “Generate both documents.” Before the recap, Deliberator asks about unresolved requirements one at a time. For example, when a web app needs a mobile layout, it asks whether to simulate a phone in the browser or test on a real device. Ask “why” for an explanation. Say “leave open” to defer an ordinary question or assumption. Answers are saved separately from approval of the recap. With no idea yet it asks what you want to design.
2. Correct the recap as often as needed. Say “yes” after checking it, or “keep discussing” to pause drafting. These are ordinary replies.
3. The app requests the specification first. It checks for a worked example, scope, numbered requirements, references to your discussion, and an action and expected result for each requirement.
4. The checked specification is saved as a checkpoint before drafting the blueprint. The blueprint must match the requirement IDs and source references and contain a test for each one. The app publishes the requested pair together after both pass. A specification-only request ends after the first file. A blueprint request requires a checked specification and will prepare one first if necessary.
5. The app asks for one repair if a draft fails its checks. After an interruption or repeated failure, use `/resume` if needed and say “retry”. The app continues at the saved step. A correction invalidates the earlier review. Revisions preserve prior files.

Document requests and approval use English phrase matching. If a request is missed, use “Generate both documents”, “Write the specification” or “Generate the blueprint”. The app controls the sequence and checks structure. Codex still interprets requirements and writes the prose. The test cases describe how to check the proposed product. Deliberator does not implement that product or run those cases.

## Seeing and checking an idea

New sessions start with their own requirements, decisions and verification choices. Deliberator can reuse project and personal preferences. Previous transcripts stay in their original sessions. Use **/resume** to continue the same work. An excluded test method never selects an alternative.

“Where are we?” reads the current checkpoint directly from SQLite. “What did we discuss last time?” reads the most recently active other session in this project. Neither advances the conversation.

Ask “Show me what happens when I type 8 ÷ 0” or “Draw where we are and what needs to change.” Deliberator uses everyday examples and draws simple flows and choices directly in the terminal. Pictures adapt to the available width and appear again on resume. Ask for text only when preferred.

When asking for documents, try “Generate both drafts and show which decisions still need checking.” Both files include a discussion map. Follow a note link such as N12 to see the reasoning and the original message number. Type “Show message 42” with that number to read the exact prompt locally, even after it leaves the recent conversation. The lookup only works in the same project.

The app flags unlinked decisions and requirements in the current discussion, invalid note references, and differences between numbered requirements such as R-001 or REQ-002 in paired documents. This checks links and identifiers. Read the example and the open choices to verify the meaning. The generated map contains summaries of active session notes and cited project notes, excluding personal notes. Review the files before sharing. Previous revisions stay unchanged.

## Reading the illustrated documents

Compare the [bookmarks specification](examples/bookmarks/SPEC.md) and [blueprint](examples/bookmarks/BLUEPRINT.md) with the [API specification](examples/api/SPEC.md) and [blueprint](examples/api/BLUEPRINT.md). These examples use live test discussions with the source prompt embedded for portability.

Both files include the same architecture and data flow. A Mermaid flowchart is paired with a numbered Markdown table so all connections remain readable without a diagram viewer. Follow a requirement link to see its test, sources, and the flows or screen regions it affects. The blueprint repeats the specified behavior alongside its implementation guidance.

For a visual product, describe the screens and controls in your own words. For example, “A web app with two screens, a library with a narrow folder sidebar and a detail screen.” Each screen has a text sketch, sample content, placement and width rules, interactions, screen states and any requested small-screen behavior. For an API without a user interface, say “backend only, no UI”. This keeps the architecture and omits the page layouts. Check the planned format in the recap before confirming. Exact placement still needs your review if the original idea left choices open.

Session counts cover active non-personal notes from this discussion. Decisions and requirements are categories within that total. The separate memory count covers other available project and personal notes. Each draft preserves distinct earlier sketches from the current discussion, labeled as historical examples. Repeated sketches, earlier document handoffs and sketches from turns containing personal notes are excluded. Existing files are unchanged. Resume the session and ask to regenerate both documents for a new illustrated revision.

## From documents to implementation

Open Deliberator **in the directory you want to change**. Keep the data directory outside the project. Verification runs through Codex in that same workspace or Git worktree. Checks run in place with the permissions of your Codex setup. Only approve plans for trusted projects. Use a separate worktree if you want to keep current edits apart from implementation work.

1. Generate both documents, review the recap and confirm it. If a session predates structured specifications, regenerate both first.
2. Say **plan implementation**. An analyst inspects the project inventory and selects relevant source files. A planner proposes a graph and a separate reviewer checks it. An invalid or rejected plan gets one automatic revision with its previous draft and review feedback. If review is still open, ask what needs fixing, say **retry planning**, or request a revision. Implementation stays locked until review passes. No product edits happen during planning.
3. Deliberator asks one setup question at a time. Say **back** to choose requirements, specification or blueprint, or make a correction directly with **Change R-016 to use the desktop browser at a mobile width**. Say **cancel** before entering a change to return to the same planning question. Review the correction and say **yes** to save a new linked pair. The old plan stays locked and the app offers to plan again. Say **show plan** for the full checklist and file assignments, or open `IMPLEMENTATION.md`. Resuming a session returns you to the unanswered question. Ask “Why do you need that?” or “Could we use an existing server?” A question or a refusal leaves the current decision open. Say **yes** to accept just the current request. Confirm any manual setup, such as a test account, administrator-installed software or a physical device. Keep passwords and tokens out of chat. If an installation needs administrator privileges, handle it outside Deliberator. Say **check again** for an automatic check. A reply of “done” cannot override a failed check. To request another plan, say “Revise implementation plan: reuse the existing formatter”.
4. After the review, say **approve plan** to recheck the environment and authorize editing in the current directory and running checks. The default is autonomous. Approval includes adding necessary supporting tasks. For smaller batches use one of the alternatives below.
5. The terminal prints the report paths. “Show evidence R-001” retrieves the check results. An integrated journey and independent review must pass before completion.

| Natural-language reply | Effect |
| --- | --- |
| back to discussion | Save the current question and return to the project discussion |
| continue planning | Resume the saved setup conversation |
| approve ready tasks only | Explicitly start independent work while automatic checks are unresolved. Permission decisions and manual confirmations still have to be completed |
| approve plan supervised | Authorize one ready requirement and its necessary supporting work |
| approve plan milestone | Authorize the current group of ready requirements |
| approve next | Advance by one task or group in the selected mode |
| approve task R-002 | Select a ready task in supervised mode |
| implementation status | Read stage, verified outcomes and blockers |
| show dependencies | List services, required configuration and missing credential names. Add a task ID for one requirement |
| recheck dependencies | Refresh dependency and permission checks without editing the project |
| show permissions | See saved permission checks, plan approvals and missing access for each requirement |
| approve permissions R-002 | Grant only the pending access for this task and resume work |
| recheck permissions | Refresh the report without starting implementation or changing the plan |
| show verification tools | Show the most recently checked tools and missing prerequisites per task. Add a task ID to narrow the list |
| show changes | List files edited per task |
| show activity | Read the latest events |
| pause implementation | Finish active steps and stop dispatching, or stop idle monitoring |
| resume implementation | Resume after a pause or interruption using saved checkpoints |
| resolve R-002: use the existing date formatter | Give the manager a clarification for a blocked task |

Ctrl+C cancels running work. Use `/resume` and select the session after restarting. The terminal accepts queued messages during execution. Pause and exit requests stop new dispatch while active steps finish. Status replies can be previewed during execution and printed in full when the queue drains. These phrases use English pattern matching. No extra slash commands are needed.

Decisions and planning questions are saved with the plan. Use `/resume` after restarting. Revising the plan starts a fresh approval review. Deliberator distinguishes user-confirmed setup from automatic checks. It flags foreseeable later interruptions separately. Acknowledging a possible future check does not verify its result.

### Scheduling, corrections and evidence

The scheduler prioritizes work that unlocks other tasks. It starts with two workers. After two measured, small handoffs it can run four independent steps in parallel. A failed agent call, a compaction, or a request using at least 70% of its context window reduces new dispatch to one worker until the last four calls are clear. In-flight work finishes. An existing `DELIBERATOR_CONCURRENCY` setting from 1 to 6 overrides this automatic scheduling. An idle analyst can look ahead while an earlier task finishes. Conflicting file assignments are serialized. Editors receive selected source and return exact text replacements. Deliberator checks the path and original content before applying an edit directly to the working tree. It keeps private before/after backups. It does not create commits, install packages, deploy software or automatically roll back an entire run.

### Model selection and handoffs

See [what changed and the calculator results](IMPROVEMENTS.md).

Deliberator checks the models and reasoning levels advertised by the local Codex App Server. Selection applies to the current thread only. If a requested combination is unavailable, Deliberator uses the configured Codex selection for that call. Set `DELIBERATOR_ROUTING=configured` before launch to keep the configured selection for all roles.

| Work | Model | Reasoning |
| --- | --- | --- |
| Confirmations, short straightforward clarifications and setup explanations | GPT-6 Luna | Medium |
| Longer or ambiguous discussion | GPT-6.3 Astra | Low |
| Specifications, blueprints, initial planning, plan review and manager decisions | GPT-6.3 Astra | Medium |
| Targeted planning corrections, acceptance repairs and final replay selection | GPT-6 Luna | High |
| Project inventory and investigation | GPT-6 Luna | Medium, high for integration |
| Unresolved technical decisions | GPT-6.3 Astra | Medium |
| Apply the source-specific integration brief | GPT-6 Luna | Medium, high for corrections |
| Other edits and designing checks | GPT-6 Luna | Medium for a scoped change, high for linked or complex work |
| Browser walkthrough design | GPT-6 Luna | High, with Astra medium for initial scripts reused at FINAL |
| Verification repairs | GPT-6 Luna | Medium for focused changes, high for harder retries |
| Guidance on a recurring verification problem | GPT-6.3 Astra | Medium, advice only |
| Routine independent review | GPT-6 Luna | Medium |
| Sensitive, uncertain, complex integration and final review | GPT-6.3 Astra | Medium |

Corrections, dependencies, multi-file writes, browser or service checks, integration and large handoffs trigger the higher setting for the assigned role. The implementation plan includes instructions alongside each requirement's acceptance criteria. For a reviewed standalone creation, the planner's analysis can be reused when the target is absent, no other files or services are needed and verification uses only a plain runtime. Existing files and linked changes receive their own analysis. Each edit still passes through path and source checks, verification and independent review. Model selection grants no permissions.

### Independent acceptance examples

Before edits start, the plan reviewer supplies an action and expected result for each requirement and FINAL. Changes to existing files also need a distinct example of behavior to preserve. Deliberator checks the entries, records them in IMPLEMENTATION.md and passes them to the editor, verifier and reviewer. An approval without an observation for each example sends the check back for evidence. The reviewer still judges whether the evidence is correct. Old approved plans keep their previous checks until replanned.

When a blueprint adds a different action or expected result, new plans carry it into VERIFICATION_PLAN.md and require a separate observation in the review. An exact match with an existing acceptance example needs only one observation. If a reviewer leaves a field empty, Deliberator first asks them to check the recorded evidence again. Missing evidence still requires verification.

### Sharing verification between documents

A blueprint can adopt its own requirement’s specification check by ID. Deliberator fills in the original action and result, so BLUEPRINT.md remains readable on its own. A reference to another requirement or a conflicting result triggers a draft correction. Any additional behavior still needs its own check. Similar wording alone never merges two tests.

The verifier uses the shared action and result once. If an independent example already covers that exact pair, its observation satisfies the shared check. Otherwise review requires a separate observation for the pair. FINAL still runs independently.

Execution handoffs omit generated paragraphs when the complete requirement or action and result already appear in the same task. Successful browser reviews can refer to an identical layout value by ID and record a repeated button press with its count. The underlying evidence remains in the project history. Failed checks, diagnosis and specialist escalation bypass these browser reductions.

### Integration handoff

Before submitting the plan for review, Deliberator combines duplicate decisions only when their wording and reasons agree. It groups checks for a task when isolation, permissions and original commands match. A conflicting browser assignment goes back to the planner. A broken decision link can be repaired separately using the approved agreement, discussion and task graph. The resulting plan still requires independent review and user approval.

The planner records shared decisions once with reasons and the IDs they apply to. For example, a set of pages can use a common layout decision. Each page receives that decision, while an unrelated background job does not. A grouped request includes one copy per decision.

Luna reads the current files and receives the verified findings of direct prerequisites. If it identifies an unresolved technical choice, Astra receives a focused question, the relevant requirements and decisions, and up to six short excerpts selected from files already in scope. The controller checks that the quoted landmarks exist. A gap the specialist cannot resolve goes to the manager. For integration work, a separate Luna editor receives ordered changes and any specialist direction. File changes invalidate stale instructions.

A separate reviewer checks actual verification evidence. Planning can flag a task for specialist review in any language. Routine checks use Luna. Sensitive work, complex integrations, failed checks and the final journey go to Astra. An uncertain routine review requests a second assessment. Agents cannot expand permissions or accept a missing observation. If a specialist is still unsure, the manager must resolve the issue before completion.

Before running isolated Python and Node scenarios, Deliberator checks for empty bodies and simple dispatch mistakes such as repeating a named scenario under another case. Luna receives the affected lines and the cases to preserve. When a call was placed beside a passing check and its own case contains a placeholder, the controller permits the exact move into that placeholder. Any additional edits require separate review. Complex code still needs execution and review.

Every final check runs again. For local isolated corrections, Astra can carry forward an explicitly confirmed finding when its binding, project context and fresh proof still match. The reviewer sees the product sources, corrected checks and fresh results, and must confirm that earlier findings still hold. A disputed finding restores full review.

The project register is regenerated from saved state. Approved decisions last for that plan. A finding from a completed task is reused only while its revision and file fingerprints still match. Changes reopen affected checks. The register is local to one project and plan.

### Reusing the approved project description

New sessions save the checked blueprint alongside the specification. After verifying the saved documents and decisions still match the approved pair, planning joins behavior, design and tests by requirement ID. Both sets of source links are preserved. The tool inventory uses a smaller view without page geometry, while the planner and reviewer receive the layouts. The reviewer receives one copy of each distinct environment profile. Sessions without a stored blueprint still use the original Markdown documents.

For a repeatable browser walkthrough the first verification brief includes the final worked example and interaction requirements. The browser driver runs the worked example as one ordered sequence before the remaining checks. It requires actual interactions and reads a fresh display value at each checkpoint. The final stage repeats the steps on a new page and has its own verdict. A check that omits an essential step still needs correction. Once script design starts, an incomplete script or interrupted browser tool call returns an explicit failure. An approved replay that cannot use its original local browser setup pauses for that setup. Neither case silently starts a second interactive walkthrough. Pages outside the scripted driver’s scope can still use the interactive verifier.

### Integration and reusable checks

Before approval the plan reviewer supplies an integration contract for each assignment that writes files and depends on another assignment. It records the interfaces, changes, existing behavior to keep and a combined example. For one approved write target, the controller can prepare the handoff from the reviewed contract if the target and shared inputs still match planning and every prerequisite has a current verified result. An analyst checks missing information, changed inputs or unresolved questions. Short files are supplied in full. If excerpts leave the editor blocked, the controller retries once with complete assigned files within the context limit.

Open the verification plan link in the implementation report to see each task's checks, input files, dependencies and linked decisions. IDs ending in V plus a number identify acceptance examples. Q steps are quick checks and B steps are browser checkpoints recorded after binding to the actual interface.

On supported local pages with buttons and an output element, a short sequence of visible labels and expected text can run before designing the complete walkthrough. When the contract calls for label fit, this also checks for overflowing labels. A mismatch goes to diagnosis. A confirmed faulty procedure requires a corrected check of the same behavior. Node and Python verification scripts are instructed to exercise the combined example first. Other interfaces continue through the available browser, MCP or manual checks.

A change reopens the affected tasks and downstream tasks. Local HTML script and stylesheet references are tracked alongside declared files and imports. Checks sharing one task or continuous browser state run together because earlier interactions can affect later results. The controller can reuse reviewed steps when their task contract is still valid. Each reopened task needs new observations and review. FINAL still runs independently.

### Coordinating related checks

For independent cases, a correction to one case's requirement links leaves the others eligible for reuse. Changes to shared setup invalidate the affected group. If a reviewer identifies missing evidence and every gap maps to a known case, the verifier receives those cases for repair. During integration review, Astra can request specific earlier records. A requirement mentioned only in instructions to fix the final check does not by itself require another review of that record. FINAL still runs fresh.

Before launching a browser, Deliberator checks some common Playwright mistakes, including treating a response's `status()` method as a number. It can also warn when clicking the initial React view may leave it unchanged, or when two sessions may have loaded different data before an action. For simple Playwright helpers it can flag a missing action callback or a wait that always expects GET when a matching route declares POST. This uses a bounded scan of current files, skips ambiguous route methods and sends the specific warning to the verifier. Timing repairs must preserve the runner setup. A check missing a required setup call can add it while retaining the existing setup sequence and other case bodies. These warnings help the verifier choose where to wait. They cannot establish that the app works.

A standalone writer can wait for another planned edit to a file it watches before running verification. Deliberator checks for dependency cycles before adding that wait. When the exact edited files are known, their watchers and downstream requirements reopen. A task waiting only for an edit can keep its result when its producer is merely rechecked. Unknown changes still trigger the broader dependency checks.

For related local journeys in the same feature, a verifier can receive up to two short observations from completed, reviewed tasks. For example, reloading may open the catalogue and require a navigation step to return to a user's history. The controller checks the command, file snapshot and review before sharing. Related checks still start in parallel.

When local tasks share a planned journey, the verification plan links to `BEHAVIOUR.md`. Deliberator prepares common setup, linked discovery paths and examples from shared test files once. Matching jobs receive one compact copy. Changed files lose their hints. Before execution, a check that waits on reload for a response normally triggered by a click can receive a targeted correction request. This catches specific browser helper patterns. An intentional change can keep its original check.

The map also records simple examples of what an actor waits for after clicking a control or refreshing. A change in one browser can leave another browser showing old data. Selecting an already open view may leave it unchanged. FINAL receives examples from current files in its approved dependencies and must still demonstrate the result with fresh data. These examples come from adjacent literal test steps and cannot infer every application's update rules.

A verifier can receive up to two short, provisional warnings during a turn through Codex live steering. Delivery is best effort. A warning can arrive too late, and checks never wait for another agent. Warnings cannot approve a result or replace final verification. Every task must collect its own required evidence.

If a fixed primary check fails and independent diagnosis identifies a product error, autonomous execution can route a compiler diagnostic directly to the approved writer. This requires an exact project-relative file location, a single current owner and an existing dependency or edit gate. The original task waits for the correction and runs verification again. Ambiguous results follow the usual diagnosis and escalation process.

### How verification repairs work

1. **Agree on the examples.** During planning, Astra checks the intended change, behavior to preserve and relevant boundary cases. For example, if only the owner may cancel a request, check both a successful cancellation and another member's unsuccessful attempt. Each example in the verification plan has a stable key such as `R-001.edge1`.
2. **Check the test before running it.** For generated scripts and commands, Luna points each planned example to a case, executable line or command. An example marked as needing extra evidence cannot point to the existing main command. For Python and Node checks the controller first looks for exact case IDs, labelled observations, named helper calls or unique assertion labels such as `# @checks edge1` or `// @checks preserve1`. Only unresolved locations need a mapping request. A valid location alone cannot establish that the check proves the requirement.
3. **Explain a rejection.** A reviewer giving a definite rejection identifies the problem, target, expected and actual behavior, reason, precise correction, what to preserve and the fresh evidence needed. For the cancellation example, verify that the other member's attempt fails and the owner's request remains pending. Save the instructions with the evidence.
4. **Protect working checks.** Targeted repairs retain runtime, permissions and case boundaries. When isolated failures are identified, the other case bodies stay intact. The controller detects common runner and environment changes during evidence repairs. This check is pattern-based. A diagnosed setup problem can require a setup change.
5. **Count each issue separately.** The controller tracks the revision, problem category and affected examples or target. A new problem gets its own retry count. After two attempted corrections fail on the same structured finding, the manager must change approach. Five findings across the revision also limit automatic retries.
6. **Keep Luna responsible for repairs.** Under default routing, a recurring issue can receive Astra's detailed advice before Luna edits the check. A corrected check must run again and pass independent review. During a browser-only FINAL repair, matching backend checks can run again from the approved script. Old observations cannot substitute for fresh results.

### Grouped implementation and recovery

In autonomous mode the scheduler can combine up to four independent new modules (six when recent calls are metered and show low context pressure) with the same plain runtime in a single request per role. This is limited to reviewed standalone briefs with separate target files, no dependencies, no extra permissions and no prior failures. Related jobs share linked notes. Each edit stays confined to its own file, and each check runs separately. Every outcome still receives its own review decision. A failure leaves successful siblings alone. Usage lists the participating IDs together and counts the shared call once.

For a failed automated check an independent reviewer diagnoses the problem. A product defect goes to editing, a faulty check or missing evidence goes back to verification, and unavailable access returns to setup. Ambiguous problems and repeated verification failures go to the manager. Astra can diagnose a repeated problem and give Luna instructions for the next correction. On supported button-driven local pages the approved plan may designate a browser task to repeat at FINAL. The controller replays only the recorded clicks and expectations from a reviewed task on a fresh page. The new observations require independent review. When diagnosis identifies a product defect on the first attempt, the controller can reuse the same browser steps once after an edit in the same run. It starts from a fresh page and requests a new review. A faulty check needs a new procedure.

After completion, use the existing `resolve R-001: describe what you observed` action with the affected requirement ID to report a discrepancy. Deliberator reopens that requirement and its dependents, then checks the report before making changes. New requirements still belong in a document revision.

### Direct corrections

For a first, unambiguous product defect, the reviewer can identify one exact piece of text in a single approved file. The controller checks the file version and uniqueness of that text. If eligible, the editor receives the correction directly. An edit that widens the target returns to investigation. A change across handlers or files, an uncertain issue, or a task flagged for specialist review requires further investigation. The original verification procedure can run again after a product correction, including when a reviewer spots a defect in a completed browser run. Every repair still needs new observations and review.

### Avoiding repeated work

When a plan review identifies specific tasks or sections to fix, the planner can change only those parts. The controller checks the merged plan and requests another independent review. A broad rejection can still require a new draft.

During implementation, compatible independent tasks can share a correction request. A confirmed problem in identical check scripts can share a diagnosis within the run. Each task still needs its own observations and approval. The reviewer gets one field per example. When an approval omits observations, the controller requests a corrected report. A manager retry also reuses the recorded evidence while the inputs are unchanged. A genuine evidence rejection still requires a new check.

The terminal flags a third call for the same task and role and summarizes measured session usage at the end. No spending limit is required.

### Estimated costs

Deliberator estimates API-equivalent USD costs automatically. [OpenAI standard rates](https://developers.openai.com/api/docs/pricing/) checked December 13, 2026 are stored locally for short context. Per million uncached input, cached input and output tokens respectively, Astra 6.3 costs $8, $0.40 and $40. Luna 6 costs $0.10, $0.01 and $0.50. These estimates exclude subscription pricing, credits and non-token fees. The CLI shows coverage when some calls cannot be priced. Old log entries with model and token counts use the published snapshot. Recorded estimates retain their original rates. To override the table, set the optional environment variable `DELIBERATOR_PRICES` to a JSON object keyed by model ID. Each entry supplies numeric `input`, `cached` and `output` prices per million tokens. Cached input is deducted from the regular input count. Missing rates or measurements and unsupported cache write pricing leave the total unavailable. The manager receives measured estimates and counts by role when it investigates a blocker. For a direct correction the controller compares eligible editor prices using the same approximate input size and a 500-token output estimate. This estimate sets no response limit. The comparison is informational. Default routing keeps repairs with Luna, subject to model availability and configured routing. Specialist review and verification remain mandatory where required.

### Agent context and usage

Say **show usage** during a session. The implementation folder contains **USAGE.md**, with totals by role, model and reasoning setting and the sequence of handoffs, including retries. The local session log under `DELIBERATOR_HOME` records measurements and field names, without copying prompts or replies. Token counts come from the last cumulative Codex usage update for each fresh thread. Cached input is included in input. The peak is the largest reported single request relative to its window. Calls with no usage event are counted separately from measured calls. Agent time can overlap.

Each specialist starts with its assigned outcome, relevant design and notes, prerequisite results, selected files and any correction. Duplicate fields are removed from the outgoing copy. Planning and final integration cover the whole project. Scheduling uses measurements directly, without calling a model to monitor the other agents or requiring a token allowance. The project manager model still handles exceptions.

For compatible static pages with buttons and a single output, Playwright MCP inspects the local preview. During an approved replay, the bundled Playwright driver runs the early combined check on its own page. Only a successful check unlocks the complete walkthrough. The driver accepts only the controller's local static preview, blocks external requests and can run up to six independent scenarios at once, depending on CPU and available memory. Longer scenarios start first. Each uses a separate browser context. Results stay in the original order. Repeated actions still produce real clicks. Configured external providers and other interfaces keep their existing verification paths.

The main journey always runs. For a reviewed procedure, a named independent scenario can retain its evidence if the shared inputs, scenario definition and all its declared independent module revisions still match. Unknown dependencies, changes to shared files and FINAL require fresh execution. The verification report labels reused evidence. All scenarios remain subject to review.

The editor receives a larger or smaller source window based on successful handoff sizes in this project. Deliberator uses numeric measurements from up to eight earlier project sessions. It does not import their text. When the reviewer supplies a certain, exact, single replacement within the approved write set, the controller checks the file snapshot and unique anchor before applying it. Ambiguous changes require investigation. Every edit still requires fresh evidence and review.

### Repeating checks on a running local app

Before planning, set `DELIBERATOR_PREVIEW_URL` to a running loopback test page. With the built-in desktop browser and Chrome or Chromium available, Deliberator can plan repeatable checks for links, buttons, checkboxes and same-origin GET requests. It can interrupt a request or hold a real response until a later action completes. Review the proposed method and setup questions before approving browser access. Use disposable test data because visible text and JSON responses can enter review evidence.

For files that must stay unchanged, optionally set `DELIBERATOR_EVIDENCE_FILES` to a JSON array of absolute paths, for example `'["/tmp/test-data/catalogue.sqlite"]'`. Use up to 16 regular files of at most 32 MiB each. Keep the same list in the same order when resuming. Deliberator compares content fingerprints against planning and pauses on a mismatch. Matching fingerprints only establish equality at the times checked.

See the [four live project runs](benchmarks/four-repos/clean/README.md) for measured costs, remaining manual work and local replay instructions.

### Manual browser checks

When the approved documents require manual browser verification, the plan identifies the affected outcomes and final journey. For responsive web layouts, desktop browser emulation can cover phone-sized screens and taps. Reports label these results as emulated. Explicit physical-device requirements still need a device or a change to the reviewed documents. Say “use desktop responsive mode” to revise mobile checks, or “return before planning” to discuss the documents. Retries keep revisions for the same document pair. Confirming access does not count as a verification result.

For a static site the plan can name an HTML entry such as `calculator/index.html`, even inside a larger Node repository. Deliberator serves that directory with its built-in Node HTTP server on an available loopback port. The interactive terminal prints a preview URL while awaiting a manual check. The URL can change between checks. A phone cannot reach your computer’s loopback address directly. Use a trusted port forward or serve the same files locally on the phone. A configured local `DELIBERATOR_PREVIEW_URL` takes precedence.

Follow the actions and expectations in `VERIFICATION.md`. Report the actual result in the terminal, for example `manual result R-014 pass Desktop Chrome 1280x800 and mobile Safari 390x844, opened the page and saw readable rounded controls on both.` Use `fail` with the observed problem for a correction. Deliberator checks the file snapshot before recording the observation and sends passing reports to independent review. Changes invalidate affected results.

### External dependencies

Planning looks for services such as payment providers, databases, storage and messaging in the specification, blueprint and selected project sources. It also collects package names from package.json, common environment variable references in code, and variable names from root .env.example, .env.sample and .env.template files. This is a bounded scan. Review dynamically configured integrations and any proposed variable names in IMPLEMENTATION.md.

Say **show dependencies** or **show dependencies R-001** to see each task’s required and optional services, credential names, other settings and affected downstream tasks. VERIFICATION.md also includes this assessment. A fixed Codex command checks whether named variables are nonempty and returns only presence flags. Planning never calls the service to test a login. A present variable does not establish that the account is authorized or the service is reachable.

Missing required configuration pauses the affected task before edits. Independent branches continue. Optional integrations do not block work. Configure test credentials outside chat in the environment used to launch Deliberator. Private dotenv files are not loaded by the checker. If you change exported variables in another shell, restart Deliberator from that shell and use `/resume`. Say **recheck dependencies** and then **resume implementation**. Keep secrets out of source, documents and command output. Exact matches for known credential values are filtered from captured verification output, but encoded values or project-specific secret stores may escape filtering.

### Verification tools and permissions

Planning checks whether Deliberator can edit assigned paths and whether Codex can read the workspace and run commands. For checks that need a local server, it tries opening and immediately closing a temporary loopback port. It checks the configured network policy without contacting external services. Access to specific services and MCP authorizations may remain unconfirmed until use.

Say **show permissions R-001** to inspect a task. **Approve plan** authorizes the listed access for each task. Supervised and milestone modes still control when tasks run. Deliberator uses the selected profile only in the verification process, which ends after the check. It leaves global Codex settings unchanged. The saved plan retains approval for retries and rechecks of that same task.

- **Workspace-write** lets verification commands write across the workspace, for example to create build output.
- **Local server** can require command networking so a browser can reach the project. **This also permits outbound connections** under the selected network policy. To avoid requesting server startup for a browser check, provide an existing local preview URL before planning.
- **External network** allows commands to reach external services subject to Codex policy. The verifier is instructed to make only approved read-only test calls. The profile does not restrict traffic to an individual endpoint. Service permissions and credentials are separate.
- **Browser and MCP tools** are listed per task. Provider policies and additional authorization requirements still apply.

Deliberator tests temporary permission profiles using fixed checks during planning. Project commands run only after approval. Deliberator does not select full access or replace custom profiles. If Codex denies a permission, the task stays blocked. Say **recheck permissions** after correcting the environment, then **resume implementation** to retry.

If a task later needs more access, it pauses while independent work continues. Inspect the request and say **approve permissions R-001** to grant the pending access for that task. Ordinary resume does not grant permissions. Decisions and verification profiles are recorded in the implementation reports.

During **plan implementation**, the verification manager asks Codex which MCP tools it can see. The analyst and planner use the repository, specification and blueprint to select checks for each outcome and the final journey. The plan lists required tools and missing prerequisites. The manager checks again during task analysis and before verification. Availability means a tool was found. Permissions and runtime behavior are tested when the check runs.

- Local checks run through Codex `command/exec` in the project directory with a 60-second timeout. For a single deterministic check, a task can declare `cmd:executable` and use the project's own tool. Deliberator sends the program name and arguments separately and compares actual standard output with the expected nonempty text, ignoring trailing whitespace. An unexpected result fails even on exit code zero. Multi-step checks, expected failures, exact whitespace checks and other custom assertions can use a Node or Python harness with installed tools. The independent reviewer still checks coverage against the approved examples.
- Automated web interface checks use a Playwright-compatible MCP server. Deliberator prefers a configured provider with `browser_navigate` and `browser_snapshot`. As a fallback, run `npm ci` in Deliberator and have Chrome or Chromium on PATH. The fallback launches a headless browser for the session without changing global Codex settings. Approval of the plan includes local browser navigation and ordinary interactions like clicks and form input. Plain HTML projects with a root `index.html` and no `package.json` get a temporary local preview of their actual files. For a running development server, set `DELIBERATOR_PREVIEW_URL=http://127.0.0.1:5173` to its actual address before starting Deliberator. Otherwise the verifier can try the project’s own startup command if Codex permits it. Playwright may write snapshots under `.playwright-mcp/`.
- Plans can require specific commands, npm packages, environment variable names and MCP tools. Discovery checks variable presence only. A tool check needs recorded successful calls from Codex, plus independent review of the observed behavior. Browser checks require local navigation and a recorded inspection of the page after the last interaction. Additional permission requests, unavailable tools and missing dependencies can block verification.

Say **show verification tools** to see saved readiness. If a tool is missing, provide it and say **resume implementation**. Unrelated branches can finish while the affected task waits. A command exit code or a claim of success alone cannot complete a requirement. The reviewer checks the evidence against the original acceptance criteria.

Ordinary failures return to editing with the action, expected result and observations. Repeated failures or missing prerequisites wake the manager. It can reuse work, insert a supporting task, request analysis, retry, route a correction or ask for help. Dependencies are checked for cycles. Added tasks inherit the original requirement. They do not increase the number of user outcomes. Independent branches continue when a different branch is blocked. Changes to approved documents or decisions require a fresh reviewed plan.

The app watches a completed interactive session while it is open. Changing a mapped input invalidates affected evidence, reopens the corresponding requirements and their dependents, and reruns the final journey. Previously approved work can be edited automatically if rechecking fails. Pause before making unrelated changes that you do not want automatically corrected. Closed sessions do not run in the background. Resuming checks for changes made while closed. Impact analysis uses declared files, task relationships and common static local imports. List dynamic dependencies, assets, configuration and shared files explicitly when reviewing the plan. Unmapped dependencies can be missed. Tasks sharing a file may both be rechecked.

### Reporting a problem after completion

Use the existing **resolve** message with the requirement ID and what you saw. For example, **resolve R-002: On a fresh page click Open, Save. Expected output "Saved", observed "Pending".**

Deliberator reopens the requirement and its dependents. It runs their approved checks on the current files. During a correction, every affected browser scenario runs again, even if an edit restores an earlier version of a file. Unrelated outcomes keep their approvals.

For supported local button pages, a fresh-page instruction with known, comma-separated labels and one explicit expected display can become a check directly. If the saved suite passes, Deliberator checks for missing coverage. It can request a single new example for less structured reports. An independent example needs the local browser driver. For a Node or Python check, an additional script must stay within the existing runtime and permission scope. New examples enter the registry after review. Manual checks still need human observations.

After a fresh failure, an earlier exact replacement can run again only if it matches the failed file state and would restore the approved fingerprint of all watched files. For an isolated one-line change, Luna checks the cause against the failed example and approved source before an edit. When all approved scenarios pass and only the explicitly reported example fails, Luna can diagnose that example separately. Broader linked browser failures go directly to Astra.

If the watched files return to their approved state, Deliberator compares the fresh walkthrough with the approved procedure and observations. The reviewer gets the starting display, buttons pressed and resulting display for each checkpoint. The full record stays in the verification report. The shorter handoff requires matching layouts, script order and resource statuses. Rejection, missing coverage or uncertainty triggers a full review.

A local diagnosis can use a smaller source excerpt and an earlier approval. Uncertainty, sensitive work and disputed findings can trigger a specialist review. The final journey has its own fresh run and review. Elapsed time in the correction report includes pauses until completion.

### Reports and limits

The app stores implementation checkpoints in SQLite. It writes the following reports to `~/.deliberator/implementation/<session>/<run>/` by default.

- `KNOWLEDGE.md` links the goal, shared decisions, supporting messages, task instructions and verified findings.
- `CORRECTIONS.md` follows each post-completion report through verification and review, including retries, elapsed time, token counts, compactions and estimated costs.
- `REGISTRY.json` records approved check versions, their file fingerprints, review decisions and browser steps or scripts.
- `USAGE.md` lists the models, estimated API costs and information passed to each call.
- `COMPONENTS.json` maps approved tasks, interfaces, decisions, dependencies and verified revisions.
- `PERFORMANCE.md` records measured usage, elapsed time, repeat requests, accepted handoff sizes and controller actions.
- `IMPLEMENTATION.md` tracks the graph, file scopes, original decisions and changes to the route.
- `VERIFICATION_PLAN.md` maps checks to the work and lists bound procedures.
- `VERIFICATION.md` records scripts, file fingerprints, captured results, reviews and superseded evidence.
- `COMPLETION.md` reports current coverage, unresolved work and the final outcome.

The files are regenerated from saved state. Edit the plan through the discussion. Selected source, reports of failures and observed output can be sent to Codex. Reports and backups may contain sensitive project content. Keep them private. Workers use separate short-lived Codex conversations. Input is bounded, so large files and large assignments may need smaller tasks. Hidden paths, symbolic links, generated directories, some sensitive file types and binary edits are excluded. The initial workflow targets text-based projects with locally runnable checks. Work that requires remote services, desktop automation, unavailable browser tooling or expanded permissions may need human intervention.

## Storage and privacy

Deliberator stores plaintext SQLite history in `~/.deliberator/history.sqlite` and numbered revisions in `~/.deliberator/documents/<session>/<revision>/`. Set DELIBERATOR_HOME to change the storage directory. Keep it outside shared or tracked folders. The app prints the paths to SPEC.md and BLUEPRINT.md. A revision creates new files, preserving your edits to old copies. Review generated content before relying on it.

Each model request launches a local Codex app-server process and uses your configured Codex account. Discussion requests include the session opening, earlier transcript, recent messages with illustrations, active notes, the current session’s drafts, and the opening and last four messages of the most recently active other session in this directory. Document requests include the current transcript, non-personal notes and current drafts. Very long inputs can exceed the model’s context limit. Repository inspection can supply additional content. Avoid including private material you do not want sent to Codex.

Prompts are saved before a request. Responses, mode changes and model-extracted notes are recorded on successful completion. SQLite keeps a local copy of the full transcript. Ask to review or correct notes if the model misclassifies something. Retiring a note preserves its history. Personal preferences carry across projects, project decisions across sessions in one directory, and exploratory notes stay in one session.

## Development

With Node 24.12 or newer and Codex CLI available, run `node --test src/test.ts src/*.test.ts`. Tests use real Codex workspace commands and tool discovery with simulated agent replies. With npm installed, run `npm ci` and `npm run check` for static checks.

### Planning and verification recovery

Before independent review, Deliberator checks the draft locally for missing or duplicate tasks, broken dependencies, invalid verification assignments and setup conflicts. When several checks wait for code from the same task that edits no files, the planner gets every affected check in one repair request. It also sees missing dependencies and cycles in the same pass. For multi-task corrections it keeps connected edits together, sends up to two groups to Luna and then reconciles any shared sections using the updated graph. Task requests keep the agreement, notes, cited exchanges and dependencies. For sealed documents they can omit source bodies owned exclusively by unrelated assignments. Astra reviews the combined plan with the full context. No partial correction authorizes work. Planning allows at most five draft attempts.

Astra must either reject the plan with a correction or approve it with every requested acceptance check, including the final journey. If a check fails local validation, Luna gets up to two attempts to repair the affected entries. For a setup helper error, Luna can change only the list of helper names. Where the runner cannot call helpers, Deliberator proposes an empty list locally and sends the original error to Astra. The controller checks the merged result before Astra independently reassesses the corrections, related tasks and final journey. Unaffected examples are retained only within that review, and Astra must confirm they still apply.

When a final replay would exceed the limits, Deliberator checks combinations of the selected groups against the actual expanded examples, including regressions. Luna can choose a combination that fits and must supply a focused checkpoint for each group left out. Existing checkpoints stay in place. Astra must confirm the exact revised journey addresses the original requirements or reject it. If no combination fits, the full review must resolve the issue. Unresolved findings keep implementation locked. Execution still requires user approval and fresh final checks.

Read-only model requests have an absolute deadline even when output continues to stream. Readbacks and targeted Luna planning repairs have two minutes. Other generation requests have four minutes. The separate two-minute inactivity timeout remains in effect. An interrupted readback, document draft, inventory, plan or plan review gets one automatic retry. An interrupted targeted planner request switches to Astra for the same scope. Cancellation stops recovery. These deadlines do not limit workspace verification commands.

A plan interrupted during review keeps its generated inventory, latest planning response and pending example corrections in the session database. Retrying planning checks the current documents, planning inputs, available tools and source excerpts before reusing a matching draft. Recovery never repeats an edit or grants permission. Finishing the plan clears the temporary checkpoint.

For a local static button-driven application, the desktop verifier records page height, viewport height, vertical scroll position, bottom control bounds after scrolling down, and the original top controls after scrolling up. It restores the initial position. It also reports the widest observed output and its internal scroll position. Other drivers may need different checks.

When a single counted button entry should display exactly the repeated text, the browser procedure can use `@repeat(N):label` and `@repeatedInput`. The driver expands both from the same bounded count and compares against the real output. A literal expectation remains literal. A reviewed local sequence assigned to FINAL runs again on a fresh page. The controller checks the observed sequence against the approved steps, including after a retry.

The controller rejects empty test scripts and standalone interpreter flags before execution. Compatible affected tasks can request replacement scripts together. Each task still runs and reviews its own evidence. A failed product assertion remains a separate issue.

### Autonomous execution and retry monitoring

After approval, Deliberator prepares the relevant blueprint section and visual references once per requirement for the current run. It refreshes file contents, decisions, findings and verified dependency facts as the work progresses. In a grouped request, matching visual descriptions of at least 160 characters can travel once in `sharedVisuals`. Each job retains its own ordered references. The browser receives the same scoped task information, with exact duplicate design and test text removed. Saved documents and raw observations stay intact.

On the first automated browser check of a planned integration, Luna can propose a single-line correction for an observed display mismatch. The task must have an approved example and one assigned file. Sensitive work, explicit specialist requests, additional permissions, services, manual checks and ambiguous findings remain with specialists. The controller checks that the proposed source fragment is unique and current. If a local correction cannot be established, Astra receives the full diagnosis request. Applying a change still requires fresh verification and independent review. This routing uses the existing model availability and configuration rules.

In autonomous mode the scheduler checks for pressure before another investigation, edit or verification request. It can wake the manager before a third attempt, after context compaction, or before repeating an unusually slow request. With three or more comparable successful calls, the slow threshold is three times the median with a 45-second minimum. Otherwise it is two minutes. These automatic thresholds apply between requests. A long first call can finish normally. An exact pending repair ticket can proceed directly.

The manager receives the affected task, prior finding, call count, elapsed time, token usage and an indication of shared requests. A manager decision starts a new retry window for the task. Unrelated ready work stays eligible. Look for `Manager redirect` in the performance report. Manual checks, access approvals, independent review and FINAL remain in force. No user spending limit is required.

When the same revision returns to the manager, it also sees the last three directions for that revision and totals for repeated roles across earlier interventions. This keeps a series of short retries visible even if each individual request finishes quickly. Changing the plan or revision separates the histories.

### Planning changes to an existing application

Start planning as usual. Deliberator indexes the eligible project files locally, then uses the approved outcomes to rank relevant files. Use **show plan** to find the reports in the implementation directory. No extra command or token setting is required.

* **APPLICATION.json** maps files, interfaces, endpoints, rules, tools, planned tasks, outcomes, note IDs and original message IDs. Each relationship carries its basis so that a literal route match, a static clue and a reviewed decision remain distinguishable. This is a planning snapshot. See **VERIFICATION.md** for actual checks.
* **REPOSITORY.json** records the planning snapshot, directory counts, file fingerprints, selected symbols, local imports, callers, route hints and possible API links. It contains metadata, without source bodies. The private project cache rechecks content hashes each planning pass, reparses changed sources and resolves edges again so additions and deletions are reflected.
* **BASELINE.md** lists what should change, which examples should keep working, potentially affected files and related tests. Planning records expectations only. The report adds observed results after approval, then links them to the independent review of the edited application.

The analyst gets a ranked list when the inventory exceeds 7,000 characters. Each planning role gets up to 5,000 characters of repository link entries plus summary fields. The planner and independent reviewer still get the approved document context, active notes and cited conversation. The review prioritizes the actual files selected for editing. These sizes apply only to repository hints. Source selections, documents and observations have separate limits.

After approval, Deliberator checks eligible preservation examples before dispatching edits. It can use the approved local browser, a declared native command or a Node or Python check. It records those calls separately in usage history. In supervised and milestone modes only authorized tasks are eligible. A failed required check can run again after unrelated work if its protected inputs still match the approved snapshot.

* **Observed** means a check returned output successfully. The report shows the evidence so you can judge what was covered.
* **Failed check** records a problem before editing. The cause might be an existing defect or a faulty check.
* **Unverified** means the original behaviour could not be established. This includes manual checks, external services, checks requiring explicit elevated permissions, unavailable tools and stale files. These gaps are reported and do not automatically halt implementation.

When a plan explicitly requires an original observation from an eligible local check, Deliberator holds that task and any writer of its inputs until the check succeeds. Independent work continues. Luna gets up to two setup repairs for recognized import, syntax and timeout failures. An assertion failure stays visible for investigation. The check cannot gain permissions or change the approved expectations. The same safeguards on required observations apply to isolated suites with original checks.

For Python and Node checks using a disposable copy, planning follows indexed imports within the proposed file list. The plan reviewer sees any added inputs. Files outside that list and dynamic imports may still need an explicit plan change. Identical successful original checks within a feature can share a result during one pass when their files, checks, environment and permissions match. **BASELINE.md** identifies the originating task.

The reviewer compares the original evidence with fresh results for the required examples. A baseline never counts as a post-edit pass. Later revisions need their own review. The comparison covers planned examples, not every behaviour in the application.

Static relationships are hints. Dynamic imports, aliases, framework conventions and generated routes can be missed. Matching literal URL paths may also suggest unrelated endpoints. The index follows the existing workspace exclusions and text size limit of 512,000 bytes. It labels unsupported files as unindexed. Large tasks may still need smaller source selections.

### Application discovery before requirements review

When you ask to review an existing app redesign or use **next** to prepare the documents, Deliberator checks the current project before the requirements recap. Hybrid mode uses wording in the conversation to recognize work on an existing app. Repository mode also runs discovery without those cues. Empty projects and conversational-only sessions bypass it.

Deliberator indexes eligible UTF-8 text across nested directories, including files with unfamiliar extensions and no extension. It keeps existing exclusions for hidden paths, generated directories, symlinks, sensitive filenames and files above the size limit. A folder name or a particular manifest is never required. Local analysis looks for entry points, import references, usage declarations, public calls, request paths, desktop windows, pipelines, browser interaction and build tools. These signals can coexist. Your goal helps choose the first question.

For a terminal program, Deliberator asks about input, output and exit status. For a library, it asks about a public call. For a service, it asks about a request and its effects. Say **show me what you found** to see a short map and possible tools. Discovery checks for executables without running project commands. Planning checks the actual tools and permissions for each outcome. A missing candidate only matters if a task needs it.

If no interface is evident, Deliberator can ask permission to send a small sample for interpretation. Saying **no** continues with your description. Saying **yes** allows up to three filenames and five filtered lines per file, each line limited to 90 characters. Filtering cannot guarantee that all project information is safe to share. The interpretation stays a suggestion. The same session can reuse it while the selected file hashes match. Your confirmed answers still go through requirements review, document generation and plan approval.

Developers can extend the trusted analyzer list in `src/delivery/adapters.ts`. Each adapter returns optional evidence from a path and file text. Give it a unique versioned ID and change that ID when analysis changes so old facts are reparsed. Deliberator does not load plugins from the inspected project. General indexing works without a matching analyzer. The depth of semantic analysis depends on the available adapters and tools.

The local repository index supplies a short selection of relevant files, possible routes and connections. An existing test title can suggest an example to discuss. Discovery does not run the test. The complete file graph stays local.

For a web interface with an HTML entry or a running loopback preview, choose how to inspect the app. For framework apps, set `DELIBERATOR_PREVIEW_URL` to the local test server. Use a disposable test account and non-sensitive data. Headings and visible control labels can appear in the report and discussion.

| Answer | What happens |
| --- | --- |
| **Yes** | Read the opening page headings and controls without clicking. |
| **No** | Continue with file-based discovery. |
| **Explore** | Follow eligible links on the same origin and try tabs, expandable buttons and disclosure panels. |
| **Sign in** | Open a fresh visible browser. Sign in there, then type **explore** or **demonstrate** at the terminal’s browser prompt. |
| **Demonstrate** | Show a journey yourself. Reach the starting screen, then type **ready**. |

Sign-in and demonstrations need a desktop and interactive terminal. Never paste passwords or codes in the terminal. The browser prompt waits five minutes for each answer. Type **cancel** to close the browser. The browser starts without a saved login and closes at the end of each run. You can repeat exploration from the change or preservation question.

During a demonstration, use **mark** at each meaningful change and **done** at the outcome. You can identify a control from the preceding screen by number, such as **mark 1**. Discovery distinguishes changes in the page address, headings, controls, page regions, field constraints and visible signals such as a dialog opening or a field being marked invalid. A change to entered text alone does not count as a new step. A user-confirmed journey needs a changed screen and an explicit finish. An unchanged or interrupted path is never reported as completed. Forms and consequential actions are for the user to demonstrate in a test environment.

**Explore** treats each eligible opening link, tab or panel as a section. A section starts with 12 views, five actions per path, 24 clicks including replays and 25 seconds checked between actions. In a built-in static preview, saying **explore** again doubles the budget for a section that reached its limit, up to four times the original budget. A query-dependent starting page stays within one exploration budget.

Finished sections are checkpointed locally. After an interruption, say **retry** in the same session. Deliberator reopens the starting page and can reuse completed sections of a static preview when their indexed dependencies still match. It retries partial sections and rechecks sections affected by changed files. Configured servers, signed-in browsing, demonstrations and unmatched pages need fresh observation. Saved paths are labelled as earlier observations. Dynamic loading, changing data and unindexed files can escape file-based change detection.

Automatic exploration avoids form submissions and skips query links and common destructive action labels. Heuristics cannot guarantee that every link is harmless. Loading a page runs its JavaScript. The browser request filter permits same-origin GET requests during automation. During sign-in and demonstrations, the user controls the browser and same-origin writes are allowed. Cross-origin login, popups and WebSockets are unsupported.

The journey report under `DELIBERATOR_HOME/discovery/<session>/` contains a Mermaid diagram, screens, controls, transitions and observed or partial paths. No model is called to navigate, mark screens or draw the map. One compact example enters the conversation. Form values, browser storage and raw page bodies are not collected for the map. Approved requirements and verification are still separate steps.

After exploring, you review one section at a time. For example, Deliberator could ask the following questions in separate turns.

```text
Section 1/2 · Orders
Store → [Orders] → All orders
What should change here?

Section 1/2 · Orders
What must keep working here? Give an action and the result you expect.
```

You can ask for more detail during the section review. These requests read the saved observations locally and keep the same question open.

| Say | What you get |
| --- | --- |
| **Show layout** | A text sketch of the main path’s last screen, with approximate placement and measured sizes. |
| **Show journeys** | Up to four paths with the actions taken and the visible change at the end. |
| **Show rules** | Up to six possible rules with their source, such as a labelled number field’s minimum and maximum. |

The full Markdown journey report includes screen sketches and transitions. Each sketch uses the browser size at observation time. Horizontal placement is approximate, overlapping regions get separate rows, and the measurements give the position and size in pixels. If a page lacks named regions, Deliberator uses headings and controls as landmarks. A sketch does not establish how the page responds at other screen sizes.

After discussing what changes and what stays, Deliberator asks about up to three candidate rules per section, one at a time. For example, a quantity field might allow nine items while a linked function raises an error above five. Explain the desired behaviour in your own words. Check the restatement before confirming. A bare **yes** to the initial rule question cannot approve a guess. **Skip section** leaves remaining candidates unconfirmed. The recap counts outstanding rule clues separately from decisions. Confirmed answers become session decisions that both documents must cite.

Rule discovery uses visible labelled field settings and, when TypeScript is installed, simple numeric comparisons in linked JavaScript or TypeScript files that lead directly to an error, a boolean return or a client error response. It can miss compound conditions and rules in other languages. A matching file may serve several features. The app cannot tell from a code check alone whether the observed journey uses it.

The complete browser map stays local. The additional planning summary budgets 2,400 characters for section entries and favours reviewed sections. It omits stale paths and layouts and excludes the text of unconfirmed rules. The original conversation, confirmed decisions and approved documents retain their existing handling.

Say **show me what you found** for possible code connections in this section. Deliberator compares page paths and visible labels with local files, named click handlers, imports, literal requests, matching server routes and possible rules or data files. These are clues. They cannot establish which code ran. Generated controls, computed routes and indirect calls may be missed.

Say **skip section** to leave unanswered questions open and continue, or **skip discovery** to finish discovery. Decisions stay in this session. Planning checks for changed sources and receives a small selection of current clues alongside the approved material. The implementation folder’s **KNOWLEDGE.md** links the planning snapshot to note IDs, open questions, tasks and verification results. A revised task needs matching evidence and review before it is marked verified again.

You get one question at a time about what should change and what should keep working. You can ask what Deliberator found, request an explanation, correct a restatement or say **back to discussion**. Say **skip discovery** to review what's already recorded. **/resume** restores the pending question. No additional slash command is needed.

Confirmed changes and preservation constraints become session notes linked to the original answers. Both documents must cite those commitments. Review the recap before approving the documents. Preview labels and code clues cannot establish working behaviour. The later implementation baseline and independent verification still require observations.

### Existing browser test suites

If the project already has a command that runs a desktop browser journey, show Deliberator the command and its expected output during planning. Review which outcomes it covers, what should run before edits and which checks belong in the final journey. A project runner can start its own server and create its own test users. A separate public preview can still help during discovery.

If a task stops for missing local settings that the runner creates itself, you can explain this with `resolve R-001: The test runner supplies TEST_DB, TEST_USER`. Use the actual task ID and only the missing setting names. Keep values private. This correction doesn't grant permissions or mark a check as passed.

See the [Chapter House benchmark](benchmarks/journeys/README.md) for a replayable example with two members and a librarian.

For new plans, the planner and reviewer check whether each browser command starts with disposable local state and fixed inputs. When the plan marks a suite as isolated, separate requirements can share a successful observation within one run. The report names the source task. Each requirement still gets an independent review. The original baseline has its own cache, and the final journey always runs fresh.

Sharing requires matching commands, expected results, tool and permission context, and project source contents. It is disabled for external dependencies, manual checks and correction attempts. For projects over 2,000 visible files or 32 MiB of visible source, Deliberator runs the commands again to avoid repeated whole-project hashing. Leave isolation off for suites that depend on changing data, hidden files, build output or shared accounts.

If a disposable server reports a busy port, Deliberator can retry the isolated command once. A generated Node check that mixes module formats goes back to the verifier for a rewrite. A reviewer can also point to a unique fragment in one previously changed file of a multi-file task. This keeps the edit focused while preserving the original acceptance checks and review.

### How verification results reach the next task

When a review depends on earlier tasks, Deliberator looks up their approved results in the current project's verification history. It checks the task revision and the contents of the watched files. Reviewers receive the actual observations with the source task ID and revision. Matching outputs travel once. A reviewer can request a specific task's omitted details before repeating a check.

For example, the final reviewer can compare a fresh browser journey with the database rows recorded by the backend check and the file list from the scope audit. FINAL still has to run and pass. The handoff includes up to 16 prerequisites and 12,000 characters of observation text, with clipped results marked. The complete records stay in the local verification history.

If a passing check covered only part of an example, a retry can see that partial observation separately, marked unapproved. Missing evidence and faulty test scripts go back to verification. A product defect can still go to the agent responsible for the affected file, with dependent work checked again.

### Checking the planned tools

Plans must name real commands. Deliberator rejects literal placeholders such as `cmd:executable` and checks declared commands, Node packages, Python modules and permissions before handoff. For example, `py:sqlite3` means the installed top-level Python module. The check uses isolated Python without importing the project or initializing third-party packages. It checks whether the module can be located. It cannot prove the module will run or discover every indirect dependency.

When a project runner prepares its own environment, describe the actual runner during planning. Dependencies available only through that runner, custom import paths or startup hooks may be invisible to isolated Python. You can ask for a different verification method or use **check again** after a setup change. Deliberator does not automatically install packages or grant additional permissions.

### What carries over to the next verification

A reviewer can record up to two edge cases per edited task when a successful observation contains the quoted result. Once the project completes, later plans in the same workspace and Deliberator history look up cases for files they will edit. The implementation plan lists these under **Keep working**. They need fresh coverage. If an approved requirement changes the expected behavior, the plan review must identify the replacement and explain why. Old scripts and access grants stay with the original implementation.

For Python projects, the plan can record a runner’s module directories. For example, `python`, `py:example` and `pyroot:src` tell Deliberator to check for `example` with `src` on the import path and use that path for the task’s checks. One parent step is supported for adjacent package directories. Check these paths in the plan. Links and absolute paths are rejected. A changed Python interpreter requires a setup check.

A project browser suite declares its permissions once for the tasks that use it, including FINAL when assigned. A separate `inventory` task compares indexed text files with the original snapshot, checks for changes outside approved writes and repeats that check before completion. It does not cover ignored directories, runtime behavior or actions outside the workspace.

Python verification scripts can use `from deliberator_asgi import request` for an in-process HTTP request. The helper returns status, header pairs and response bytes. It has a ten-second request timeout and leaves startup and shutdown to the test. Use the actual browser or project runner for journeys that require them. A timed-out generated script gets one chance to be rewritten with the same assertions. A timeout never counts as a pass.

### How verification stays independent when agents share context

During planning, repeated long lists of source files can travel once with a reference from each task. Different lists, including lists in a different order, stay separate. The original conversation, application decisions, requirements and designs stay available to the planner and plan reviewer.

Before editing, a local Python or Node check that needs temporary writes can use a disposable Codex workspace when the task has approved workspace writes as its only extra permission. Deliberator copies the selected text sources, checks their hashes and removes the copy afterwards. Approved sibling Python package directories remain available. The copy may lack unselected files or locally installed dependencies. A check that cannot establish an observation remains visible in BASELINE.md. External services, extra grants and manual checks stay on their existing paths.

When a short setup script succeeds, the verifier for that task can use it as an example for creating fresh test data. A setup error can trigger one correction. An assertion failure remains a failed check. The implementation still needs fresh observations and independent review.

Two eligible read-only outcomes from an isolated project suite can share one review request. They need matching inputs, permissions and dependencies. Identical source text and evidence travel once inside the request, with references back to each task. Each outcome needs its own verdict and coverage for every example. Large requests split into separate reviews. Corrections and FINAL stay separate.

### Recovering missing evidence during planning

When a plan reviewer identifies a missing source file, Deliberator checks the path against the repository inventory. The planner and independent reviewer receive the same additional text. Each pass can fetch up to six files totaling 24,000 bytes. Additional repairs require a new scoped finding or newly loaded evidence and share the same five-draft limit. A remaining disagreement keeps implementation locked.

### Project checks that survive a fresh session

A project can keep required checks in `.deliberator/regressions.json`. This optional file contains plain examples. For example, a project that imports schedules could include the following check.

```json
[
  {
    "file": "src/import.ts",
    "action": "Import the same schedule twice.",
    "expected": "The second import leaves the number of shifts unchanged."
  }
]
```

When a task edits the named file, the plan includes the example and the reviewer must account for its result. These are post-edit checks. They don't assume the original application already behaved correctly. Each file path is relative to the project. The file accepts up to 48 examples and 32 KiB, with up to 400 characters per field. Use no personal data, credentials or scripts. Keep the file with the project when moving to a fresh checkout. Changing these examples requires a fresh plan. Deliberator still retains observed cases in the current project's local history automatically.

### Temporary storage and shared results

After write approval, Deliberator checks the selected temporary directory by creating, reading and removing a file under the Codex command profile. Before a temporary baseline, it also checks the disposable workspace's own access. A failed storage probe supplies no product evidence.

For isolated project suites, the controller records which command results came from another task. It checks the receiving task's revision, file snapshot, command and access settings before and after review. If the evidence is stale, verification runs again. A rejection about shared evidence gets a separate review of the existing observations before another run. A real coverage gap still requires new evidence. FINAL always runs fresh.

### Planning retries and local test settings

During a retry, Deliberator can reuse the analyst's result when its inputs still match. It remembers up to 18 recent planning file paths for the same document pair, checks them against the repository inventory and reloads their current text within the source limits. The planner still receives the approved requirements, decisions and feedback. A new review is required before implementation.

A test runner may supply a temporary setting such as a local data directory. When the analyst lists it as missing, the plan reviewer can identify the exact setting, affected checks and source statement that creates it. Deliberator checks the source reference, recalculates readiness for those assignments and requests another independent review. The dependency report records the source location. A change to that source requires a fresh plan. Remote settings, credentials, explicit environment requirements and user approvals stay in force.

### Targeted verification corrections

A reviewer can request the actual setup for a named prerequisite. Deliberator sends a limited excerpt from the recorded procedure alongside the observed results when the prerequisite is still current. The procedure explains how the check ran. Only observations can establish the outcome.

For incomplete evidence the reviewer identifies the acceptance example and the observation still needed. The verifier receives that request with up to three distinct, successful but incomplete results from the same revision and file snapshot. When a proposed script exactly repeats a procedure that missed a named check, Deliberator asks for a targeted replacement before running it. An unresolved repeat goes back through the recovery process. Each outcome needs its own review, and the final journey still runs afresh.

### Planning what to observe

When an action could affect another item, the conversation establishes whether the effect should be shared. For example, while saving one record, should the next record stay editable? The plan reviewer records the agreed outcome during the operation and after success or failure. Where applicable, this becomes a required check with its own evidence and review. A material uncertainty goes back for clarification.

During plan review, Deliberator records who performs each task, how to set up the initial state, when to inspect it and which observations the project's existing commands cannot supply. See `VERIFICATION_PLAN.md` before approval. For example, a successful checkout command might confirm an order was saved. A second check might need to hold the response, verify that the submit button is disabled while waiting, then release the response and inspect the receipt.

Preservation examples can have a separate action and expected result for the original application. Assertions that only become possible after the change stay in the post-edit review. Existing edits still need an original example. For a project command suite that preserves an existing behavior, planning requests an original command if one is missing. Inventory checks compare the original indexed files with the approved inventory before editing, including files the plan allows the editor to change. This comparison provides file evidence only. Failed or unavailable runtime checks remain visible in `BASELINE.md`.

### Running a procedure again

When the plan calls for a supplemental check, Deliberator runs the project commands and collects the additional observations before submitting them together for review. Either part can fail. The reviewer must still account for every acceptance example.

An approved supplemental script can run again for the same isolated local suite when the task, procedure, tools and access still match. The plan reviewer can explicitly link FINAL to one prerequisite with identical isolated commands and the same supplemental steps. Deliberator checks the current prerequisite, procedure and access again before replay. Otherwise the verifier prepares a separate check. Other tasks can receive short setup excerpts as references. FINAL always needs its own fresh execution and independent verdict.

A specific missing FINAL observation goes back to the verifier. Previously omitted prerequisite output can still be brought into review when available. Ambiguous findings and disputed results retain their independent review paths.

### Correcting a verification procedure

For isolated local command suites, a reviewer can send a specific verification or evidence correction straight back to the verifier. Deliberator checks the source snapshot, task revision, procedure, tools and permissions before offering the previous Node or Python supplement as an editing template. Replacements must match unique, non-overlapping text in that script. The runtime and permissions stay fixed. A repeated correction or a fourth distinct correction on the same revision and snapshot goes through the manager. Product defects and access requests keep their separate handling.

Each correction needs fresh observations and independent review. FINAL reruns the full sequence. Review requests can share exact duplicate content and index repeated report lines in order. The stored observations stay separate. Verification commands have a 64 KiB capture limit per stream. Reaching that limit fails the check and requests a more concise report. Long baseline summaries retain both the beginning and the end.

### Verification reuse and review costs

Deliberator compares generated scripts with the redactor's output before retaining them. A literal `[redacted]` used to mask diagnostic output can remain in a script when its recorded fingerprint matches the script that ran. A changed script, a changed approval or a newly detected value requiring redaction prevents reuse. Historical records without the necessary fingerprint do not gain approval.

For a first, specific verifier correction, Luna at medium effort gets the rejected script, the reviewer's correction, missing checks, acceptance examples, decisions and limits. It can request full context by returning no edits. Ambiguous edit locations also trigger one full-context attempt. A response trying to change permissions or replace the entire check outside the edit protocol is rejected. All changes still need execution and independent review.

Compatible read-only reviews can share identical material in one request. Deliberator compares the combined request with the size of the two individually compacted requests. Pairs above 56,000 bytes must save at least 20%, stay within 80,000 bytes together and fit within 56,000 bytes individually. Each outcome needs its own verdict. Explicit specialist reviews and FINAL run separately.

### Finding evidence before repeating work

When an approved local command suite passes but an extra Node or Python check cannot import an undeclared module, Deliberator can give the verifier one attempt to fix the check. It includes setup excerpts from current, reviewed prerequisites and marks matching runner configurations. The verifier still needs to run the corrected check under the existing permissions. Missing declared tools, denied access and repeated import failures follow the usual setup process.

Reviewers see excerpts from up to 16 current prerequisites within a 12,000-character output budget. Long excerpts show both ends. Naming requirements in a missing observation, for example “Compare R-001 through R-004”, can bring up to 32,000 characters into review, with at most 16,000 per named result. A second specialist look requires additional evidence after the first specialist review. Omitted values remain unknown. A previous result cannot replace a required fresh observation.

For a comparison with the original project, an extra Node or Python check can use `__PLAN_SHA256(exact/path)__` inside a string. Deliberator fills in the fingerprint recorded for that path during planning. For small projects with an approved inventory, the verifier receives a short reference for each recorded path, such as `__PLAN_HASH_1__`. References are specific to one request. Unknown paths or references must be corrected before execution. The controller checks the approved inventory against the actual files before final review and again before completion. Specific content and behavior checks still apply.

Corrections involving original files, recorded evidence or several interacting browser views can go straight to the verifier with sources. A precise gap confined to an extra check can skip a duplicate opinion on the unchanged shared command. Disputes about the shared result still receive specialist review. The corrected check must pass independent review, and FINAL still runs separately.

### Working by feature

The planner groups related requirements under one capability from the approved documents. The implementation plan shows each feature's progress, shared files, dependencies and links back to the individual outcomes. A new prerequisite inherits its parent’s feature. Existing plans without feature names still work.

For example, searching a catalog and filtering the results may share a data reader. Deliberator can send the reader once with both instructions. If both changes need to edit that reader, the planner assigns the shared change to one task and orders the other work around it. Compatible first attempts can share an investigation, edit or verification request. Each requirement keeps its own acceptance examples, results and review. A correction reopens affected work through watched files and both dependency types. The feature name alone never reopens an outcome or grants approval.

Compatible local Python and Node checks with approved workspace writes can share one request to design their tests when this saves at least 10% of the request size. A paired verifier can write identical setup and matching cases once. Deliberator expands the code before validation, keeping each task’s bindings. A verified sibling can also provide a short setup example when its files, runtime, permissions and setup agree. Each task still needs its own post-edit evidence and review.

Within one delivery run, two first attempts in the same feature can share a successful isolated check when the executable setup and case, workspace fingerprint, revision, primary suite, runtime and approved access match. Deliberator records the owner in the output. Different scenarios still run independently. Repeated cases within one task, failures, repairs, external services and FINAL cannot use this shortcut.

**PROCEDURES.md** lists the available verification methods and their review status. For matching read-only tasks, the controller can run a previously reviewed supplemental script again when the inputs, expected behavior, tools and access still match. The receiving task gets its own evidence.

During compatible local checks, Deliberator keeps the preview and browser running. Every check opens a clean browser context. When the plan includes a disposable demo account, a local read-only walk can copy its starting state in memory and confirm the visible identity before interacting. A changed project, different account or different access prevents reuse. If the identity expires, setup gets one fresh attempt. Sign-in itself needs a fresh test.

Project-owned runners keep their isolation rules. Within a disposable Python check, `actor_sessions(login, identify, reset)` can reuse login setup only when the project can reset the test data and confirm the actor. External services and real accounts do not use the shared browser starting state. FINAL runs separately from the warm environment. Deliberator closes the processes it owns when execution ends.

### Coordinating implementation and verification

An implementation plan distinguishes three kinds of dependencies.

| Plan field | What the scheduler waits for |
|---|---|
| `depends` | Each listed requirement must pass review before dependent edits can begin. |
| `baselineInputs` | Capture the named original observations before editing. The full preservation review waits for the related edits. |
| `verifyAfter` | The listed tasks must finish their edits before the current check can run. Their own checks may still be in progress. |

For example, the interface and a service can be built independently. A browser check that uses both needs both edits. During planning Deliberator also looks for planned writers of files used by browser checks and project browser commands. The plan diagram shows these links as dotted arrows. A circular wait is rejected during planning. The manager can link an unfinished writer already in the plan if a missing prerequisite surfaces during verification.

For example, to preserve a sign-in flow while changing two screens, capture its original behaviour first. Both writers can then proceed as their other dependencies allow. The preservation check runs against the combined result. A writer that needs a reviewed prerequisite keeps its `depends` entry. The retry monitor accounts for grouped baseline calls separately from implementation retries.

The controller runs approved primary commands first. The verifier can edit the supplemental script only. If a sequence needs its own starting state, the verifier must perform and observe that entire sequence in order. A failure before the supplemental script starts goes to diagnosis. For an eligible isolated suite, an unchanged retry can retain the unexecuted script while the controller runs the command again. Two primary failures on the same inputs prevent another identical manager retry. A genuine unresolved problem can still require a decision. A separate import recovery attempt is available once per task revision, even after an unrelated escalation.

Planning identifies missing Python and Node libraries by task. Reviewers can propose an equivalent check using installed tools when an optional helper is unavailable. A named library correction can update the affected assignments and final journey while keeping the rest of the proposal. A new, scoped finding can receive one additional repair within the three-draft limit. The complete plan still goes through readiness checks and independent review. Required dependencies, permission decisions and the final handoff remain explicit.

### Recording the original behavior once

A passing project command can leave an important detail unobserved. For example, a test may show that a request was approved without showing whether the member's history was empty before borrowing.

Before plan review, Deliberator identifies isolated suites that have an original command and a suitable Python or Node interpreter. The reviewer marks the original examples that need extra observations. Deliberator derives `procedure.originalChecks` from their positions. For example, marking the third example records `preserve3`, even when the first two need no additional checks. A new behavior with no original example cannot be marked. The approved original command still runs.

For those suites, each original example in a new plan needs a distinct excerpt from the approved original command's expected output or a separate observation with named fields. Deliberator checks the excerpt against the command during planning. The actual command must still run successfully before editing. An example marked as needing extra verification automatically requires a separate original observation when it has a before example. A new action with no equivalent in the original app stays in the post-edit checks. The reviewer checks whether the evidence covers the agreed behaviour.

When an approved file audit covers the full indexed repository, a separate original example requesting only `indexedPaths` and `sourceHashes` can run locally without a verifier call. The controller checks the current files against the approved inventory, including additions and removals. Small reports carry the paths and SHA-256 values together. Larger ones reference the complete columns in `REPOSITORY.json` by inventory digest and file count. Any other requested observations still need their own evidence.

Within a compatible group, Deliberator collects identical original examples once across requirements. The original action, expected result and set of required fields must match. Each requirement keeps its own reading and the baseline report names its source. Deliberator retries incomplete readings and checks the files again. Post-edit evidence and verdicts stay separate.

For isolated Python checks that specify `runpy.run_path`, Deliberator can supply a short setup example when one approved runner and its functions match current source. This grants no additional permissions.

When a required local comparison fails before editing, two unrelated examples may have shared test data. For a structured mismatch with complete, bounded evidence, Luna can try one correction in a fresh disposable workspace. Every comparison label must remain in order, including duplicates. An independent reviewer examines both scripts and their results and must confirm that only the test setup was wrong and the agreed behavior was preserved. An ordinary assertion failure, an uncertain verdict or a missing comparison keeps the work blocked.

For newly planned extra comparisons, the reviewer lists the values needed before editing in `before.requiredFields`. For example, a comparison of a submission and its receipt might need `requestId`, `receiptId`, `status` and `responseBody`. The verification plan displays these fields. A successful command that returns only a status still leaves the comparison open. Deliberator reports the missing fields to Luna, retries just the incomplete examples and checks saved observations again on resume. It accepts actual zero and false readings. Writers that depend on the missing comparison wait while unrelated work continues.

This guard checks the fields that the plan declares. Review still checks their meaning and whether the script observed them. Older approved examples without a field list keep their original validation until replanned.

When a dependent check compares behavior across tasks, its verifier can see saved original examples from current, reviewed prerequisites. Named requests take priority over incidental file matches. The packet still holds up to six records and 6,400 characters of original values. An earlier observation describes the starting point. The integrated behavior still needs fresh evidence and independent review.

For isolated local suites with a declared Python or Node interpreter, Deliberator can collect the extra observations before editing. Up to six tasks can share one request to prepare checks when the command, tools, services, runner settings and access match. Each result is recorded under its own requirement and example in `BASELINE.md`. Each generated example runs in a separate process. Deliberator saves each valid reading immediately, including compact structured results. It checks source snapshots and asks Luna to retry only missing examples. If the retry still leaves gaps, Astra provides instructions for a final Luna recovery attempt. A failing process cannot supply readings. A changed source invalidates the group.

When a required local before command or original example is missing, Deliberator holds the affected task and edits to its inputs. Independent work can continue. Check `BASELINE.md` and say “resume implementation” to retry after resolving the issue. Recovery requires the original inputs to remain unchanged. In supervised or milestone mode, Deliberator can ask for one dependent task’s original checks before an approved edit. That one-time approval leaves the dependent task’s edits pending.

Each task gets its own recorded values. FINAL can receive original results from up to six relevant requirements, with a combined limit of 6,400 characters for the extra values. A verifier may still need to reconstruct an original observation if it was unavailable or omitted.

### Preparing verification

Before running a new supplemental Python or Node script, Deliberator checks for several common errors. These include Python syntax errors, calls to helpers defined later, references to the in-process ASGI helper in child scripts, and a specific browser pattern that checks a positive row count before waiting for that row. Deliberator checks JavaScript syntax and flags common Playwright mistakes such as reading `response.status` where `response.status()` is required. Python parsing uses the approved Codex workspace. It also checks simple JavaScript strings passed to Node by Python, including literal fragments joined inside a helper. Dynamically assembled scripts can escape these early checks. Actual execution and review remain mandatory. Luna can repair the affected lines first. Astra can explain a persistent problem to Luna.

When Codex writes a new FINAL check it first maps the approved change, preservation examples, linked specification and blueprint checks, regressions and any supplemental procedure to planned observations. The controller checks for missing entries. A plan for a check is never evidence. Fresh execution and an independent coverage verdict are still required.

### Keeping execution aligned with the approved plan

The first editor of an existing file receives up to 1,600 characters of successful original readings for its own preservation examples. If none fit, a short original check result can be used instead. The editor must keep existing initial, loading, empty and error states unless the approved change calls for different behavior. The full baseline remains available for review.

During planning, a reviewer can name mandatory project helpers in `procedure.setupCalls` for generated Python or Node checks. The plan shows the required calls and how to initialize the project. Deliberator omits the historical setup script when these instructions apply. Before execution, a missing call can trigger one targeted script repair. Python checks inspect parsed calls. Node checks look for the spelling of a call. Neither method proves that the helper ran or that its result was used. Independent review still checks the implementation and fresh observations.

For FINAL, `procedure.repeatCases` selects prerequisites whose approved examples must be checked again. Deliberator includes their actions and expected results after applying regression cases. Each distinct example has a separate review entry. Only the examples travel through this link. Prior verdicts cannot satisfy FINAL.

The reviewer can also add individual `procedure.checkpoints` for timing or boundary cases. For example, when a service saves a change before the screen updates, hold the response after the save, inspect the screen while it waits and check it again after release. For each checkpoint a newly generated final script must first specify the trigger, when to inspect and what to observe. The reviewer must then account for the actual result separately. These additions appear in VERIFICATION_PLAN.md before approval. Existing approved plans keep their original scope.

When the full final replay would exceed the plan limits, Luna can replace a group with several explicit checkpoints and adjust the order described in the procedure. The original checkpoints stay in place. If Astra rejects that replacement alone, Luna gets one more revision using the exact feedback and the same selected groups. Astra must independently accept the revised plan. Unresolved gaps remain open, and implementation still requires approval.

Deliberator computes replay sizes after expanding the selected examples, including regressions and removing exact duplicates. The verification plan displays the counts. The limits are four complete groups, 24 linked examples, 12,000 serialized characters and 12 checkpoints. When a group is omitted, the response format reserves a checkpoint for it before allocating any extra slots. The reviewer checks that the proposed coverage still matches the approved behaviour.

If the usual planning corrections run out on a journey-only finding, the project manager can give Luna one more focused rewrite. An independent reviewer checks the new plan. The manager cannot change assignments, request broader permissions or approve execution. A remaining disagreement goes back to the user.

### Sharing checks while keeping final evidence fresh

The verification plan numbers shared journeys within each feature. Matching requires the same isolated command, expected result and planned environment. Compatible tasks can design supplemental checks together when only part of their journeys overlaps. Each task keeps its own complete command sequence, assertions and review. Execution checks current access, files and results again before sharing any observation.

Before plan review, Deliberator looks for an original browser command that also runs after editing in a compatible task and in FINAL. The command arguments and expected result must agree. For isolated local suites it adds that preservation check to the relevant post-edit command lists. The verification plan identifies the matching task. The normal sharing rules still require matching files, environment and access. An unchanged successful observation can serve several independent reviews. Repairs rerun the primary commands. FINAL runs fresh checks.

For Python ASGI verification, the in-process `deliberator_asgi.request` helper supplies HTTP callbacks. Scripts needing their own callbacks can use `await invoke(app, scope, receive, send, timeout=10)` from the same module. It keeps the event loop responsive while workers finish, including during interpreter shutdown. Each call has a deadline of up to 30 seconds. The command still has its own 60-second limit. Preparation recognizes a common raw `asyncio.wait_for` dispatch pattern and can request a targeted repair before running the check. It cannot diagnose every application timeout.

A read-only task with an isolated local command suite can also request one direct prerequisite through `procedure.repeatCases` when it needs a fresh run of that prerequisite. The planner offers compatible standalone Python or Node checks. After the primary commands, Deliberator checks the reviewed script, files and access, runs the script again, then runs the task’s own distinct supplemental checks. The reviewer sees the fresh results. If the prerequisite changes, Deliberator rechecks it. A task that combines these results cannot supply a nested replay to FINAL.

Deliberator automatically fills `procedure.replayScripts` from FINAL’s approved `repeatCases` when the planned tools and permissions match. Candidates are local Python or Node checks with temporary write access and an isolated supplement or a standalone script without local server access. Standalone scripts can qualify even when the procedure needs no setup helper. This selection grants no new access. The verification plan lists these choices before approval. After a successful review, Deliberator records a fingerprint of the script, task, files, verdict and environment. At FINAL it checks the fingerprint, current evidence and tool access. Replaying a browser supplement also requires its primary commands in the final sequence.

The order in `repeatCases` is the replay order. Planning checks explicit ordering statements against that list and shows the sequence in VERIFICATION_PLAN.md. If the first case only has a command and no separate script, Luna covers the remaining cases in order. The controller cannot run a later script ahead of that first case.

Before asking Luna to write the remaining checks, Deliberator validates the saved scripts and their environments. For example, a test may hide a password in an error message by printing `[redacted]`. A supplemental script containing that text can run again only if it matches the fingerprint recorded before its original execution, its reviewed copy and the current approval. A changed or unavailable reviewed script triggers a recheck of the affected source and its dependents. Deliberator limits automatic recovery to one retry per affected source in a run. Repeated discrepancies stop for investigation.

Before review, Deliberator checks the actual execution records in order, including each script’s fingerprint and revision. If those records are missing after a successful command, the controller retries verification itself. A message printed by a script cannot prove that another check ran.

For a matching local suite, a later task can receive a short navigation, timing or setup correction from a prerequisite or a task in the same feature. The earlier repair must have passed independent review on current files. The later suite must contain the same commands and expected results, including duplicates. Their order can differ for advice only. Execution still follows the approved sequence. Guidance can include up to four tag names when a reviewed repair replaced a first-match lookup with a search across multiple elements. Neither a script nor a result transfers through this path. The verifier still has to exercise the behaviour again.

Each eligible script runs again under its original access after FINAL’s primary commands. The verifier receives the linked case identifiers and writes the remaining checks. A failed component prevents the remaining supplement from running on that attempt. The independent reviewer still needs fresh observations for every required case and checkpoint. A partial supplement cannot later be reused on its own.


### Independent verification cases

Planning separates task-specific original checks from FINAL checkpoints and repeated examples. Before sending the plan for review, Deliberator checks for incompatible exact output or exit codes assigned to the same isolated post-edit command in the same environment. A before command can still expect a different result.

For isolated local suites with approved temporary writes and a Python or Node interpreter, the verifier can describe a shared setup once and supply separate scenarios. Each starts in a new process with a fresh temporary directory. The script must initialize its database and browser session there. External services and shared databases are not reset by the controller. Steps that depend on each other stay together in one scenario.

If one scenario fails, Deliberator can retain successful siblings during a repair in the same run. This requires matching project files, revision, access, setup and case code. If a reliable project fingerprint is unavailable, every case runs again. The reviewer sees which readings were retained. No partial result grants approval, and FINAL always collects fresh evidence.

### Verification and independent review

The approved specification, examples and blueprint remain the standard for acceptance. The runner compares values. An independent reviewer checks what the script actually exercised, whether the expectations match the agreement and whether every example has evidence. A passing command or a count of comparisons cannot approve a task.

Generated Node and Python checks can use two built-in helpers. For example, a check that waits for a screen to finish loading can then compare the displayed book count with the agreed value.

```js
const { compare, until } = globalThis.deliberatorChecks;
await until(() => page.getByText("Loaded").isVisible(), visible => visible);
compare("Available books", await page.getByRole("listitem").count(), 3);
```

```python
from deliberator_checks import compare, until
until(lambda: page.get_by_text("Loaded").is_visible(), lambda visible: visible)
compare("Available books", page.get_by_role("listitem").count(), 3)
```

The example assumes an existing browser page. The helpers run in the generated script process only. Use bounded reads with the polling helper. It checks every 50 ms with a default deadline of five seconds. The runner compares JSON values after execution, so scripts must handle any required early stop themselves. Missing or malformed comparison records, mismatches and failing exits prevent a pass. Reviewers still check the origin of the readings and the chosen expectations.

A compatible isolated suite can reference a short, complete setup from a reviewed prerequisite. Deliberator checks the source, approved runner, setup instructions and access again before inserting it. Only the shared setup is copied. The new cases run separately and reviewers see the expanded script. For exact command matches the review request can point back to the full expectations already in the command list. The original transcript remains in the audit log.

Luna can review a read-only outcome even when it depends on earlier work. Each dependency needs a current, successful review record. The outcome also needs its own evidence, either a successful isolated command suite with matching output or a complete file inventory with the original sources for every changed path. Small supplemental checks require controller-verified comparisons. Approved temporary writes or a local server can support local checks. Review routing never changes permissions.

For example, Luna can check that a queue still displays pending items in order after an earlier change. If a check is missing, Luna is unsure, rejects the result or cannot respond, Astra receives the full evidence before any correction. Sensitive outcomes, complex integrations and explicit specialist requests go directly to Astra. FINAL still runs fresh checks and gets an independent Astra review.

To shorten review requests, Deliberator can reference a matching command by number when its arguments, exit status and exact output repeat in another record. Each record keeps its source and any differing observations. The stored audit log stays complete.

When a reviewer explicitly finishes checking the product code and identifies a specific missing observation, Astra can review a corrected supplement without receiving large unchanged reference files again. The request keeps edited files, named files, the previous finding, the agreement, the full updated check and fresh evidence. Changed inputs invalidate this shortcut. Any disagreement or uncertainty restores full sources. FINAL always needs its own review.

An independent reviewer can also confirm individual observations from isolated cases when the only problem is missing evidence elsewhere or a verification defect confined to other named cases. The controller checks the source and approval record, main command output, case assignment, shared setup, executable body and fresh case output. A disputed case cannot supply prior credit. The next reviewer receives the shared setup, corrected cases and fresh results. Deliberator can omit a long unchanged case body only when all its bindings have confirmed findings and matching proof. The reviewer must explicitly reconfirm those findings. If the reviewer raises a doubt, Deliberator restores the full script and sources. Changed inputs invalidate the corresponding findings. FINAL always runs fresh and keeps all product sources and fresh observations in the independent review. An unchanged isolated case can retain its finding only if every additional component ran again with the same revision, digest and output. A change to shared setup changes the proof for every case using it.

### Repairing generated checks

Before execution, Deliberator flags common mistakes such as trying to click a whole collection of browser elements. The diagnostic identifies the line and tells the verifier to select the intended element while preserving the assertion. For missing checks, insertions can use a unique whole line even if the mapper copied the indentation incorrectly. Ambiguous matches and changes to case markers are rejected. The corrected script still goes through execution and independent review.

When a repair changes protected runner statements, the rejection names the original and proposed line numbers without copying environment values. A change to a passing case identifies the case and original line. After two matching rejections the manager receives a new approach to pass to Luna. For example, to compare two project copies, put the existing setup in one helper that takes the project root and call it on each copy. If that still fails, the next approach keeps the setup in place and collects observations at existing request and response boundaries. Retries remain bounded.

When a check covers most of a requirement and a reviewer asks for one more observation, the next reviewer can use both results. Deliberator records which earlier results supported approval. It checks their contents, project revision, workspace snapshot and reuse conditions again before sharing them with dependent tasks. A short follow-up alone cannot become the reusable test for the full requirement.

For independent scenarios, the verifier supplies shared setup and a separate body for each case. Deliberator assembles the script and checks the case identifiers. When a generated check has a formatting error, a syntax error or a recognized setup problem, the default routing gives Luna the first repair attempt. Luna retries with the specific error and can receive guidance from Astra. For example, Luna can correct the temporary directory used by a browser. Deliberator runs the corrected check and still requires independent review. An assertion failure stays on the normal investigation path.

Python checks can apply the approved project's environment before importing the application. The in-memory helper activates workspace and declared Python package directories and keeps the runner's short temporary path for child processes.

```python
from deliberator_runner import configure

env = configure(env)  # env comes from the approved project setup
```

This helper installs nothing and grants no additional access. Python comparisons preserve large integer identifiers exactly. JavaScript checks should use decimal strings for identifiers outside the safe integer range.

### Checking edits before designing extra tests

After a writer changes files, Deliberator can run the approved isolated project commands before asking an agent to write additional tests. This catches build errors early when the project's commands include a build. On failure it sends the actual output for diagnosis. On success it uses that result for the current step while the project fingerprint stays unchanged. A change during test design forces a fresh run. Projects without an eligible command or reliable fingerprint keep the usual verification order.

Two compatible read-only tasks in the same feature can share a request to design extra tests. Deliberator sends identical setup details once and preserves each requirement’s examples and test script. For a combined request above 56,000 bytes, both individual requests must fit within 56,000 bytes, the pair must fit within 80,000 bytes and sharing must save at least 20%. Otherwise they run separately.

### Planning and checking small corrections

Planning removes unnecessary permission requests from standalone read-only inventory checks. If an audit is combined with edits, a service, a browser suite or other tools, the planner gets the affected assignments and relevant plan sections to correct before independent review. An unresolved conflict keeps implementation locked. No permission is granted by this correction.

For compatible Python project runners, generated checks can start an isolated local server with the project's own callbacks.

```python
from deliberator_runner import local_server

with local_server(config, start, build, required=["TEST_ACCOUNT"]) as (env, url):
    # Pass env and url to the project's browser check.
    run_browser_check(env, url)
```

The example assumes the project provides those callbacks. The helper requires approved workspace writes and local server access. It calls config with a fresh directory, checks required setting names before building, and starts the server with start(env, port). The server must return a subprocess handle. The helper waits for the loopback port and cleans up on exit. The check must still wait for the application to load and verify the actual behavior. The child process keeps the project runner's dependency paths. In-process imports remain limited to the configured workspace and approved roots. Projects with different startup conventions can use their native runner.

For small verification fixes, Luna receives numbered lines with surrounding context when a finding identifies a unique location. The controller rejects overlapping edits, changes to omitted lines and edits to case boundaries. For isolated cases, parser line numbers are translated back to the full script. Astra can inspect the draft and advise Luna on a further attempt. If the bounded retries fail, the manager receives the original problem alongside the repair failure. The corrected check must run again.

A passing test can still point to the wrong requirement. For example, a sign-out requirement might point to the sign-in scenario. The reviewer identifies the wrong links and gives the intended case IDs. For a links-only repair, Luna receives the affected links, available case IDs and correction instructions. The controller rejects missing keys, unrelated edits and unknown cases. The script stays unchanged, and the corrected evidence still needs a fresh run and independent review. If the reviewer also needs a missing observation, Luna can correct the links and the script in the same verification attempt.

A simple browser call such as `await start(item);` can share a line with a later assertion. Deliberator protects the call and allows the assertion to be repaired separately. Complex setup lines retain the more conservative whole-line check.

The manager receives the repair options available for the current verification task. When repeated line edits stall, Luna can propose a complete replacement for an eligible supplemental script once per task revision. The controller retains the original runtime, permissions, case boundaries and setup protections. A new clarification on a blocked check clears its exhausted repair strategy. Repeating the same clarification does not renew that strategy, and neither action renews the automatic replacement allowance. Unresolved checks still block completion.

For a standalone local Python or Node check, a specialist who has finished reading the code can request a missing observation. If the sources and review context still match, the next review keeps edited files and files named in the finding. It can omit other unchanged files. The reviewer examines the entire corrected check and all its results again.

A reviewer can explicitly confirm preservation or shared checks proved by the primary command alone. Changes, edge cases, blueprint checks and regressions also qualify when directly tied to an unchanged primary result. A disputed result cannot support another check at the same location. If a separate observation is missing, a follow-up review can focus on the remaining evidence. This requires a matching task, agreement, source snapshot, permissions, primary command and result. The reviewer must confirm the earlier findings still hold. Doubts restore full review. Sensitive work and FINAL retain full review.

A named test case can receive a focused repair with the common setup and its own body. The controller rejects edits to hidden lines or case boundaries and sends precise range errors back to Luna before involving the manager. The original script stays unchanged until a valid repair passes validation.

When a verifier gives a line number or quotes an executable reference, Deliberator first tries to resolve it locally in the same draft. It saves the text so that line shifts cannot redirect the reference. If a location repair returns an invalid reference, Luna can choose from a bounded list of lines or cases for just the unresolved keys. That step cannot edit the script. Missing proof still blocks acceptance.

A correction can move one assertion without invalidating the source review for every other check. Deliberator compares the evidence locations individually. Changed or disputed findings need a new assessment. Sensitive tasks and FINAL still require full review.

For evidence corrections, the reviewer gets the current results in full. When shorter, the previous unapproved output refers to matching opening and closing lines of the new result, with all changed or removed lines preserved separately. The controller compares this representation with the existing line dictionary and keeps the smaller request. The stored observations stay intact.

### Resuming older local browser checks

Use `/resume`, choose the session, then say `resume implementation`. Deliberator checks the saved agreement and current sources. When an approved standalone HTML project already includes direct opening, compatible pending checks can use the local browser runner after a capability probe. This keeps existing browser approvals, explicit manual steps, named providers and pinned procedures. Current permissions are checked again before execution.

If a task’s existing assigned sources change during verification, the manager discards stale results and can retry once. Repeated changes, deletions or changes outside the task’s assigned files require inspection. Deliberator never rolls back those edits automatically. See `VERIFICATION.md` in the implementation folder for detailed observations.
