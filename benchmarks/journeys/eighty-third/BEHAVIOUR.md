# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

R-001, R-006, R-008

Common setup · R-001, R-006 · config → build → start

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

R-001, R-003, R-004, R-005, R-008

Common setup · R-001, R-003, R-004, R-005 · config → build → start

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

Reviewed · R-001 · After reload, Ada returns to Catalogue and must reopen My requests to inspect persisted request status and controls.

Reviewed · R-002 · The existing member dependency returns 401 for signed-out callers and 403 for librarians before cancellation can mutate stored requests.

Reviewed · R-003 · Reload returns Ada to Catalogue; reopening My requests showed both persisted cancellation results regardless of response order.

Reviewed · R-004 · Reload returns Ada to Catalogue; reopening My requests showed the persisted cancelled Atlas record.

Reviewed · R-005 · Reload returns members to Catalogue; reopening My requests showed Ada’s cancelled Atlas ID 1 and Ben’s approved Atlas ID 3.

Reviewed · R-006 · Reloading Ada’s signed-in page returns to Catalogue; opening My requests then shows the persisted approved Atlas without Cancel.

Reviewed · R-007 · The existing one_active index covers only pending and approved requests, so cancellation releases the book without a schema change.

Reviewed · R-008 · Reload returns members to Catalogue; reopening My requests showed Ada’s cancelled Atlas ID 1 and Ben’s approved Atlas ID 3.

Reviewed · FINAL · Reload returns members to Catalogue; reopening My requests reveals persisted statuses. Liv’s queue uses Approve rather than member Cancel controls.
