# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests retrieves authenticated, persisted history in descending request-ID order.

Reviewed · R-002 · Reload returns members to Catalogue; reopening My requests showed Ada’s original cancelled ID and Ben’s distinct approved ID.

Reviewed · R-003 · Cancelled requests remain in owned history while leaving the pending queue and releasing catalogue availability.

Reviewed · R-004 · After reload, selecting My requests restored Ada's history with Atlas pending and Birch cancelled in both operation orders.

Reviewed · R-005 · Reloading an authenticated member returns to Catalogue; reopening My requests showed approved Atlas without actions. After logout, identity access remained 401 across reload.

Reviewed · R-006 · The existing one_active index and catalogue availability predicate already exclude cancelled requests, so cancellation requires no schema migration.

Reviewed · R-007 · After Birch reuse, reopening My requests after reload showed Ada’s original cancelled ID 1 and Ben’s distinct approved ID 2 without Cancel; Birch remained reserved.

Reviewed · FINAL · Reload returns members to Catalogue; reopening My requests showed Ada’s original cancelled ID and Ben’s distinct approved ID without Cancel for both Atlas and Birch.
