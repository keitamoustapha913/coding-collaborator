# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1, J2

R-001, R-003, R-004

Common setup · R-001, R-003, R-004 · config → build → start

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

R-001, R-004, R-005

Common setup · R-001, R-004, R-005 · config → build → start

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

Reviewed · R-001 · Reload returns authenticated members to Catalogue; reopening My requests restores stored history. A signed-out member requires a fresh login before the next journey.

Reviewed · R-002 · The existing member dependency resolves identity from the ASGI session; signed-out and librarian cancellation attempts returned 401 and 403 respectively without modifying requests.

Reviewed · R-003 · Reload returns Ada to Catalogue; reopening My requests showed the persisted request statuses independently of transient failure alerts.

Reviewed · R-004 · Reloading a member session opens Catalogue; navigating to My requests revealed Ada’s unchanged cancelled record after Ben’s approval.

Reviewed · R-005 · Reloading Ada’s signed-in page opens Catalogue; selecting My requests restores the approved Atlas row without Cancel.

Reviewed · R-006 · R-006 passes. Inventory and source review confirm only the three permitted files changed; no schema, dependency, or runner modifications.

Reviewed · R-007 · Reloading an authenticated member opens Catalogue; reopening My requests restores the persisted request status and ownership.

Reviewed · FINAL · Reloading an authenticated member opens Catalogue; reopening My requests reveals persisted statuses independently of transient row alerts.
