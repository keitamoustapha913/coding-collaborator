# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

R-001, R-002, R-007, R-008

Common setup · R-001, R-002, R-007, R-008 · config → build → start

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

R-002, R-005, R-007

Common setup · R-002, R-005, R-007 · config → build → start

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests showed persisted cancellation and unchanged ownership-filtered histories.

Reviewed · R-002 · Reload returns members to Catalogue; reopening My requests displays the persisted cancelled entry without Cancel.

Reviewed · R-003 · Cancellation uses the request ID rather than the book ID; cancelling request 2 released Atlas book 1 without changing Ben’s pending request.

Reviewed · R-004 · R-004: Inventory confirms exactly the three permitted files changed. Their supplied sources contain no schema, dependency or runner changes.

Reviewed · R-005 · Reload returns Ada to Catalogue; reopening My requests showed approved Atlas without Cancel, while Birch remained available.

Reviewed · R-007 · Reload returns members to Catalogue; reopening My requests displays persisted request statuses and pending-only cancellation controls.

Reviewed · R-008 · Reload returns members to Catalogue; reopening My requests showed Ada’s original cancelled ID even after Ben’s distinct replacement was approved.
