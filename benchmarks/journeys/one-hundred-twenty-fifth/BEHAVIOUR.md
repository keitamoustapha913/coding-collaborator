# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

R-001, R-006, R-008

Common setup · R-001, R-006 · config → build → start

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

R-001, R-003, R-004, R-005, R-008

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

## Member request cancellation · J3

R-005, R-008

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

Reviewed · R-001 · Reload returns a signed-in member to Catalogue; reopening My requests displays persisted request statuses.

Reviewed · R-002 · Cancellation retains the request in member history while releasing its book and excluding it from the pending queue.

Reviewed · R-003 · Reload returns members to Catalogue; reopening My requests displays persisted cancellation history.

Reviewed · R-004 · Reload returns members to Catalogue; reopening My requests showed Ada’s original cancelled record even after Ben’s distinct request was approved.

Reviewed · R-005 · After an aborted cancellation, pending text can precede recovery; the enabled Cancel control and visible alert establish settled failure.

Reviewed · R-006 · Reload returns Ada to Catalogue; reopening My requests shows persisted approved Atlas without Cancel.

Reviewed · R-007 · R-007 inventory confirms exactly three permitted files changed. Reviewed source differences contain only cancellation UI, authenticated conditional cancellation and client typing/call. No embedded schema, dependency or runner modifications observed.

Reviewed · R-008 · Reload returns members to Catalogue; reopening My requests shows persisted cancellation without a Cancel control.

Reviewed · FINAL · Reload returns members to Catalogue; reopening My requests showed Ada’s original cancelled Atlas even after Ben’s distinct request was approved.
