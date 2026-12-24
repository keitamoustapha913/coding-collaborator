# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1, J2, J3

R-001, R-003, R-004, R-005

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

Reviewed · R-001 · After reload, reopening My requests displayed Ada’s cancelled Delta 4 without actions while Ben’s separate pending Delta 5 remained excluded.

Reviewed · R-002 · Cancellation commits before the response; a fresh SQLite connection saw Atlas cancelled while Birch remained pending and the unrelated reservation remained approved.

Reviewed · R-003 · After reload, Ada returns to Catalogue; reopening My requests exposes persisted request statuses for comparison by ID.

Reviewed · R-004 · Reload returns members to Catalogue; reopening My requests retrieves the stored cancelled status with the original request ID.

Reviewed · R-005 · Requesting a book leaves the verification helper on My requests; returning to Catalogue enables the next request in the same member context.

Reviewed · R-006 · After reload, signed-in members return to Catalogue; reopening My requests showed the approved Atlas record without Cancel.

Reviewed · R-007 · Inventory and source comparison confirm only the three permitted files changed, solely for cancellation. No schema, dependency, runner or unrelated screen changes.

Reviewed · R-008 · After reload, members return to Catalogue; the Chrome journey reopens My requests to verify persisted cancellation.
