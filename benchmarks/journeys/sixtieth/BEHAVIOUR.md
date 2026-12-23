# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1, J2

R-001, R-002, R-003, R-005, R-008

Common setup · R-002, R-003, R-005 · config → build → start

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

## Member request cancellation · J3

R-001, R-003, R-005, R-008

Common setup · R-003, R-005 · config → build → start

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

Reviewed · R-001 · Reload returns Ada to Catalogue; reopening My requests shows persisted history with controls only on pending articles.

Reviewed · R-002 · Reload returns Ada to Catalogue; reopening My requests restores the cancelled request with its original ID and no actions.

Reviewed · R-003 · Reload returns Ada to Catalogue; reopening My requests displays the persisted request statuses and corresponding controls.

Reviewed · R-004 · Ada's history retained approved and cancelled requests while Liv's queue returned only pending IDs 2 and 3 in ascending order.

Reviewed · R-005 · A stale approval of a cancelled request returned 409 without changing stored rows; the refreshed queue retained the unrelated pending request and its enabled Approve control.

Reviewed · R-006 · After Ada reloads, reopening My requests shows approved Atlas without Cancel; Catalogue still shows Reserved.

Reviewed · R-007 · The existing one_active SQLite index covers pending and approved requests only, so cancellation requires no schema change.
