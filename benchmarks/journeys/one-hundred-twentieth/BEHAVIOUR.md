# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

R-001, R-007

Common setup · R-001, R-007 · config → build → start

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

## Member request cancellation · J2

R-002, R-006, R-007, R-008

Common setup · R-002, R-007, R-008 · config → build → start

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

## Member request cancellation · J3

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

Reviewed · R-001 · Reload restores the authenticated session but opens Catalogue; reopening My requests displayed cancelled Atlas and approved Birch without cancellation controls.

Reviewed · R-002 · After cancellation commits, refreshing Liv’s queue excludes the cancelled request while Ada’s history retains it; Ben receives a distinct request ID.

Reviewed · R-003 · Cancellation uses the request ID, not the book ID: Atlas book 1 was successfully cancelled through request 2, and its history remained visible after Ben reserved it.

Reviewed · R-004 · R-004 inventory confirms exactly three permitted changes and zero outside changes. Reviewed source differences preserve schema, dependencies, identity and runner behavior.

Reviewed · R-005 · Waiting for the initial catalogue rows and matching the controlled 503 captured “Catalogue temporarily unavailable” before reload restored four rows.

Reviewed · R-006 · After reload, members return to Catalogue and must reopen My requests to inspect persisted cancellation or approval.

Reviewed · R-007 · Reload returns a signed-in member to Catalogue; reopening My requests retrieves persisted request IDs and statuses in newest-first order.

Reviewed · R-008 · Reloading a member returns to Catalogue; reopening My requests retrieves the persisted history, including cancelled entries after another member’s approval.
