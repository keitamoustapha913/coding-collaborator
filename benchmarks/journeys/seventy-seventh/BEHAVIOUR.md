# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

R-001, R-002, R-004, R-005

Common setup · R-001, R-002, R-004, R-005 · config → build → start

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

R-001, R-002, R-004

Common setup · R-001, R-002, R-004 · config → build → start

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests retrieves persisted statuses, including cancelled entries.

Reviewed · R-002 · After reload, members return to Catalogue; opening My requests restores persisted history. Selecting an already-mounted Catalogue does not trigger another books request.

Reviewed · R-003 · Request ID 1 identified Birch book ID 2; cancellation retained the history row and released only Birch.

Reviewed · R-004 · Reload returns Ada to Catalogue; reopening My requests showed the persisted independent cancellation results.

Reviewed · R-005 · Reloading a signed-in member opens Catalogue; My requests must be reopened to inspect persisted approval.

Reviewed · R-006 · Inventory confirms exactly three permitted changes and zero outside changes. Reviewed source diffs are confined to cancellation routing, transport, typing and member-row handling. No schema, dependency or runner changes.

Reviewed · R-007 · Reload returns members to Catalogue; reopening My requests reveals persisted cancellation and approval statuses.

Reviewed · FINAL · Reload returns members to Catalogue; reopening My requests restores the persisted descending request history.
