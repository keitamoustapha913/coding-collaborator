# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

R-001, R-002, R-005, R-006

Common setup · R-001, R-002, R-005, R-006 · config → build → start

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

R-001, R-002, R-005, R-006, R-007

Common setup · R-001, R-002, R-005, R-006, R-007 · config → build → start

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

Reviewed · R-001 · Reload returns the member to Catalogue; reopening My requests retrieves persisted history and restores controls only for pending rows.

Reviewed · R-002 · A stale approval returns 409 with visible feedback and automatically refreshes the queue, leaving unrelated pending approvals usable without manual reload.

Reviewed · R-003 · The catalogue exposes SQLite integer availability: 0 after approval and 1 after cancellation.

Reviewed · R-004 · Inventory and source comparisons confirm the approved three-file boundary and cancellation-only changes.

Reviewed · R-005 · Reload returns members to Catalogue; reopening My requests showed Ada’s persisted cancelled entry for both titles.

Reviewed · R-006 · Reload returns Ada to Catalogue; reopening My requests shows persisted history with Cancel available only on pending rows.

Reviewed · R-007 · Reloading Ada’s authenticated page returns to Catalogue; reopening My requests showed the stored approved Atlas row without Cancel.

Reviewed · R-008 · Independent SQLite snapshots confirmed that cancellation releases a pending book while an approved book remains reserved after rejected cancellation.

Reviewed · FINAL · Reload returns members to Catalogue; reopening My requests restores persisted statuses and offers Cancel only on pending rows.
