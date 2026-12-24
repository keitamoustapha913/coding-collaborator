# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1, J2, J3

R-001, R-003, R-004, R-005

Common setup · R-001, R-003, R-004, R-005 · config → build → start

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests retrieves persisted cancellation statuses.

Reviewed · R-002 · An aborted SQLite cancellation emitted HTTP 500 before the exception propagated; the pending row survived and cancellation succeeded after trigger removal.

Reviewed · R-003 · Independent disposable runner invocations reset server history; reopening My requests after reload confirmed that an Atlas failure did not undo Birch cancellation.

Reviewed · R-004 · Reload restores the authenticated Catalogue view; reopening My requests retrieves persisted cancelled history with unchanged request identity and ordering.

Reviewed · R-005 · A committed cancellation released Atlas while preserving its original request ID; the replacement reservation received a distinct ID and stale approval returned 409.

Reviewed · R-006 · After reload, Ada returns to Catalogue; reopening My requests shows the approved Atlas row without Cancel.

Reviewed · R-007 · .

Reviewed · R-008 · Cancelling request 2 for book 3 left Ada’s request 1 pending; repeating the cancellation returned 409 without changing either row.

Reviewed · FINAL · Reload returns members to Catalogue; reopening My requests preserved Atlas ID 3 at index 1 as cancelled while Birch ID 4 remained pending and Ben’s replacement Atlas used ID 5.
