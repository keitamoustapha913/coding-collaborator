# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

R-001, R-002, R-003, R-007

Common setup · R-001, R-002, R-003 · config → build → start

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

R-001, R-002, R-003, R-004, R-007

Common setup · R-001, R-002, R-003, R-004 · config → build → start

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

R-003, R-007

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests shows persisted cancelled entries without actions.

Reviewed · R-002 · Reload returns Ada to Catalogue; reopening My requests reveals persisted independent cancellation results.

Reviewed · R-003 · Reloading restores the member Catalogue; reopening My requests shows the persisted cancellation even after another member’s replacement request is approved.

Reviewed · R-004 · Reloading an authenticated member opens Catalogue; reopening My requests showed approved Atlas without Cancel.

Reviewed · R-005 · Request 1 belonged to book 2; cancellation used the request ID, retained cancelled history and released only book 2.

Reviewed · R-006 · R-006: Inventory confirms exactly three permitted changes; source inspection confirms no schema, dependency, runner or replacement account/storage changes.

Reviewed · R-007 · After reload, members reopen My requests to see persisted cancellation or approval; Liv’s refreshed queue excludes cancelled requests.

Reviewed · R-008 · Request 2 identified Atlas book 1; cancelling by request ID persisted cancelled history and released only Atlas.

Reviewed · FINAL · R-003 S6’s atlasBusy:false records the enabled state of Cancelling…, confirming it was disabled while Birch remained usable.
