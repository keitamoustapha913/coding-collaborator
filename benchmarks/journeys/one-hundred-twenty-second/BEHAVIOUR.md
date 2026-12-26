# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

R-001, R-002, R-003, R-005, R-006

Common setup · R-001, R-002, R-003, R-005, R-006 · config → build → start

Test example · ada reloads → click My requests (tests/journey.mjs line 40)

Test example · current reloads → click My requests (tests/journey.mjs line 57)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 29)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 44)

Test example · ben · reload → wait for Request (tests/journey.mjs line 47)

Test example · page · click Sign in → wait for Sign out (tests/journey.mjs line 13)

Test example · p · click Request → wait for visible text (tests/journey.mjs line 18)

Test example · p · click My requests → wait for visible text (tests/journey.mjs line 20)

Possible initial view · Catalogue · selecting again may not refresh (ui/main.tsx line 16)

View selector · My requests · selecting again may not refresh (ui/main.tsx line 17)

## Member request cancellation · J2

R-001, R-002

Common setup · R-001, R-002 · config → build → start

Test example · ada reloads → click My requests (tests/journey.mjs line 40)

Test example · current reloads → click My requests (tests/journey.mjs line 57)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 29)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 44)

Test example · ben · reload → wait for Request (tests/journey.mjs line 47)

Test example · page · click Sign in → wait for Sign out (tests/journey.mjs line 13)

Test example · p · click Request → wait for visible text (tests/journey.mjs line 18)

Test example · p · click My requests → wait for visible text (tests/journey.mjs line 20)

Possible initial view · Catalogue · selecting again may not refresh (ui/main.tsx line 16)

View selector · My requests · selecting again may not refresh (ui/main.tsx line 17)

Reviewed · R-001 · Reload returns a signed-in member to Catalogue; reopening My requests showed the persisted request statuses and corresponding controls.

Reviewed · R-002 · Reload returns members to Catalogue; reopening My requests retrieves persisted cancelled entries without an action.

Reviewed · R-003 · Reload returns Ada to Catalogue; reopening My requests showed both persisted cancellation results regardless of response order.

Reviewed · R-004 · Atlas book 1 was independently cancelled through request ID 3; only that request changed, and a subsequent Atlas reservation received ID 5.

Reviewed · R-005 · The existing active-status query and partial unique index allow a new Atlas request after cancellation while preserving the original history entry.

Reviewed · R-006 · Liv’s refresh returned only Birch ID 2 after cancellation; Ben’s later Atlas appeared separately as ID 3.

Reviewed · R-007 · Reloading a signed-in member opens Catalogue; My requests must be reopened to inspect approved history.

Reviewed · R-008 · R-008: Inventory reports exactly three approved changed files, zero outside changes. Source review confirms guarded cancellation, client status/call, and page interaction responsibilities only. R-001, R-002 and R-004 provide linked verification.

Reviewed · R-009 · Reloading a signed-in member opens Catalogue; reopening My requests confirmed cancellation persisted for both Atlas and Birch.
