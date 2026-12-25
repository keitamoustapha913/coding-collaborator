# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

R-001, R-002, R-006, R-007

Common setup · R-001, R-002, R-007 · config → build → start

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

R-001, R-002, R-005, R-007

Common setup · R-001, R-002, R-005, R-007 · config → build → start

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests retrieves persisted cancelled and approved entries without Cancel controls.

Reviewed · R-002 · Reloading returns members to Catalogue; reopening My requests confirmed Ada’s original cancelled ID remained separate from Ben’s approved ID.

Reviewed · R-003 · The cancellation endpoint retains cancelled history while releasing the book and rejecting subsequent cancellation or approval with HTTP 409.

Reviewed · R-004 · The existing one_active SQLite index covers pending and approved requests only, so cancellation releases a book without a schema change.

Reviewed · R-005 · After logout, the sign-in form remained visible and Sign out was absent after the reloaded session request completed with 401.

Reviewed · R-006 · After reload, members reopen My requests to see persisted cancellation or approval; both statuses had no Cancel action.

Reviewed · R-007 · Reload returns to Catalogue; reopening My requests showed Birch cancelled and Atlas pending with Cancel enabled after the interrupted Atlas cancellation.

Reviewed · FINAL · Reload returns members to Catalogue; reopening My requests confirmed that Ada's cancelled request remained distinct from Ben's approved replacement.
