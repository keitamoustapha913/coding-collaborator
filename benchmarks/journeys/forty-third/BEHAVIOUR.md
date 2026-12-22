# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel a pending book request · J1

R-001, R-002, R-006, R-007, R-008

Common setup · R-001, R-002, R-007, R-008 · config → build → start

Possible initial view · Catalogue · selecting again may not refresh (ui/main.tsx line 16)

View selector · My requests · selecting again may not refresh (ui/main.tsx line 17)

Test example · ada reloads → click My requests (tests/journey.mjs line 40)

Test example · current reloads → click My requests (tests/journey.mjs line 57)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 29)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 44)

Test example · ben · reload → wait for Request (tests/journey.mjs line 47)

Test example · page · click Sign in → wait for Sign out (tests/journey.mjs line 13)

Test example · p · click Request → wait for visible text (tests/journey.mjs line 18)

Test example · p · click My requests → wait for visible text (tests/journey.mjs line 20)

## Cancel a pending book request · J2

R-001, R-002, R-005, R-008

Common setup · R-001, R-002, R-005, R-008 · config → build → start

Possible initial view · Catalogue · selecting again may not refresh (ui/main.tsx line 16)

View selector · My requests · selecting again may not refresh (ui/main.tsx line 17)

Test example · ada reloads → click My requests (tests/journey.mjs line 40)

Test example · current reloads → click My requests (tests/journey.mjs line 57)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 29)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 44)

Test example · ben · reload → wait for Request (tests/journey.mjs line 47)

Test example · page · click Sign in → wait for Sign out (tests/journey.mjs line 13)

Test example · p · click Request → wait for visible text (tests/journey.mjs line 18)

Test example · p · click My requests → wait for visible text (tests/journey.mjs line 20)

## Cancel a pending book request · J3

R-006, R-008

Possible initial view · Catalogue · selecting again may not refresh (ui/main.tsx line 16)

View selector · My requests · selecting again may not refresh (ui/main.tsx line 17)

Test example · ada reloads → click My requests (tests/journey.mjs line 40)

Test example · current reloads → click My requests (tests/journey.mjs line 57)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 29)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 44)

Test example · ben · reload → wait for Request (tests/journey.mjs line 47)

Test example · page · click Sign in → wait for Sign out (tests/journey.mjs line 13)

Test example · p · click Request → wait for visible text (tests/journey.mjs line 18)

Test example · p · click My requests → wait for visible text (tests/journey.mjs line 20)

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests showed Ada’s persisted cancellation independently of Ben’s later approval.

Reviewed · R-002 · Cancellation conflict feedback appears before history reconciliation finishes; the pending row’s Cancel button becomes enabled after reconciliation.

Reviewed · R-003 · The existing member session identifies the cancellation owner; a conditional status update preserves request identity and prevents stale approval or cancellation from overwriting a completed transition.

Reviewed · R-004 · The existing one_active index covers only pending and approved requests, so cancellation requires no schema change.

Reviewed · R-005 · After Ada reloads, Catalogue opens first; reopening My requests shows the approved Atlas row without Cancel.

Reviewed · R-006 · The runner creates a fresh temporary database per invocation and opens each account in a separate Chrome context; after reload, members reopen My requests to inspect persisted status.

Reviewed · R-007 · A committed cancellation can remain visibly pending and disabled until its response arrives; the other request remains independently actionable.

Reviewed · R-008 · After a stale approval returns 409, Liv’s queue immediately reconciles to Ben’s replacement request while Ada’s cancelled history remains unchanged.

Reviewed · FINAL · After an aborted history load, reopening My requests returned HTTP 200 with an empty list, zero rows and zero alerts.
