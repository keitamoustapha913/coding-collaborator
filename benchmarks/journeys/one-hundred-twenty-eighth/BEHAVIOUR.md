# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1, J2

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

R-001, R-003, R-004, R-005, R-006, R-008

Common setup · R-001, R-003, R-004, R-005, R-006 · config → build → start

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests displays persisted request statuses.

Reviewed · R-002 · Cancellation commits before success, immediately releases the book and preserves the cancelled history row even after another member reserves it.

Reviewed · R-003 · Reload returns Ada to Catalogue; reopening My requests showed both persisted cancellations without Cancel buttons.

Reviewed · R-004 · Reload returns members to Catalogue; reopening My requests displays persisted cancelled records without actions.

Reviewed · R-005 · A successful approval response precedes asynchronous queue rendering; waiting for the approved article to disappear confirmed the refreshed state.

Reviewed · R-006 · The failed-login alert and signed-in navigation expose their own text directly; checking the visible role elements confirmed both feedback and identity.

Reviewed · R-007 · The existing one_active index covers pending and approved requests only; cancellation requires no schema change.

Reviewed · R-008 · Reload returns members to Catalogue; reopening My requests showed persisted cancelled history without a Cancel action for both Atlas and Birch.

Reviewed · FINAL · Reload returns members to Catalogue; reopening My requests showed Ada's cancelled Atlas without actions alongside her independently actionable pending Birch.
