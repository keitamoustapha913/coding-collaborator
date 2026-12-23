# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel a pending book request · J1

R-001, R-002, R-007

Common setup · R-001, R-002, R-007 · config → build → start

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

## Cancel a pending book request · J2

R-001, R-002, R-005

Common setup · R-001, R-002, R-005 · config → build → start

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

Reviewed · R-001 · After reload, Ada returns to Catalogue; reopening My requests displays the persisted request status.

Reviewed · R-002 · Reload returns members to Catalogue; reopening My requests shows the original cancelled record even after another member’s replacement request is approved.

Reviewed · R-003 · Member approval attempts return 403, while a librarian approving a nonpending request receives 409. Cancellation releases the book without deleting its history.

Reviewed · R-004 · R-004 inventory confirms exactly three approved files changed, with no outside changes. Source review confirms scoped cancellation implementation.

Reviewed · R-005 · After reload, Ada’s Catalogue opens first; reopening My requests showed the persisted approved Atlas entry without Cancel.

Reviewed · R-006 · The runner assigns TEST_SITE after allocating its loopback port; config supplies the temporary database and bundle paths.

Reviewed · R-007 · Reload returns Ada to Catalogue; reopening My requests showed both persisted cancellations after either completion order.
