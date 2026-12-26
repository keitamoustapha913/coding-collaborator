# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Pending request cancellation · J1, J2

R-001, R-002, R-006, R-007, R-008

Common setup · R-001, R-007, R-008 · config → build → start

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

## Ordinary lending and account access · J3

R-003, R-009

Common setup · R-003, R-009 · config → build → start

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

## Pending request cancellation · J4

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests retrieves the persisted cancelled entry without an action.

Reviewed · R-002 · The pending-only queue and active-only reservation index release cancelled books without a separate release operation.

Reviewed · R-003 · Reloading Ada’s signed-in page returns to Catalogue; reopening My requests shows approved Atlas without Cancel.

Reviewed · R-004 · Cancelled requests remain in member history but leave the pending queue and release their books; approved requests remain reserved after rejected cancellation.

Reviewed · R-005 · The existing active-request index excludes cancelled rows, allowing cancellation without a schema change.

Reviewed · R-006 · Both isolated Chrome cancellation journeys confirmed persisted cancellation, renewed availability and successful approval for Ben.

Reviewed · R-007 · Reload returns members to Catalogue; reopening My requests showed persisted cancellations and approvals without Cancel actions.

Reviewed · R-008 · Reloading a signed-in member returns to Catalogue; reopening My requests after the stale approval conflict showed Ada’s original cancelled ID without Cancel.

Reviewed · R-009 · Reloading Ada’s signed-in page returned to Catalogue; reopening My requests showed approved Atlas without Cancel.

Reviewed · FINAL · Reload returns a signed-in member to Catalogue; reopening My requests retrieves persisted completed entries without Cancel controls.
