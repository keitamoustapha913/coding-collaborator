# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel pending book requests · J1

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

## Cancel pending book requests · J2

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

Reviewed · R-001 · Reload returns members to the catalogue; reopening My requests displays persisted cancelled and approved entries without actions.

Reviewed · R-002 · Approving Atlas removes only its queue article; Birch remains pending. Ada's stale cancellation then returns 409 and reconciles Atlas to approved without a Cancel button.

Reviewed · R-003 · Cancellation uses the request ID rather than the book ID and returns the cancelled status only after the transaction commits.

Reviewed · R-004 · Reloading a member session opens Catalogue; navigating to My requests exposes the persisted history for verification.

Reviewed · R-005 · Reloading Ada’s authenticated session returns to Catalogue; opening My requests again shows the stored approved Atlas row without Cancel.

Reviewed · R-006 · R-006 inventory and scopeDelta confirm exactly three authorized files changed; all other indexed files remain unchanged.

Reviewed · R-007 · Reloading an authenticated member returns to Catalogue; reopening My requests reveals persisted cancelled or approved rows without Cancel.
