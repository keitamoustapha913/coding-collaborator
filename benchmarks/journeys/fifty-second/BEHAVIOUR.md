# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Pending request cancellation · J1

R-001, R-002, R-005, R-006

Common setup · R-001, R-002, R-006 · config → build → start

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

## Pending request cancellation · J2

R-001, R-002, R-004, R-005, R-006

Common setup · R-001, R-002, R-004, R-006 · config → build → start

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests reveals the persisted cancelled or approved status without Cancel.

Reviewed · R-002 · Returning to Catalogue before each request allows successive reservations after My requests navigation; cancellation releases Atlas without reusing its history ID.

Reviewed · R-003 · After cancellation, reserving Atlas again created ID 5 while the original ID 1 remained cancelled.

Reviewed · R-004 · Reloading after approval returns Ada to Catalogue; reopening My requests shows approved Atlas without Cancel.

Reviewed · R-005 · After reload, members reopen My requests to see persisted cancellation; Liv’s refreshed queue then excludes the cancelled request.

Reviewed · R-006 · Reload returns Ada to Catalogue; reopening My requests shows persisted statuses and restores Cancel only for pending rows.

Reviewed · FINAL · Reload returns members to Catalogue; reopening My requests reveals persisted statuses, with Cancel available only on pending rows.
