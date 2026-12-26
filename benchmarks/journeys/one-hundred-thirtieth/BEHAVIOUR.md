# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

R-001, R-002, R-007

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

R-001, R-002, R-003, R-007

Common setup · R-001, R-002, R-003, R-007 · config → build → start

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

Reviewed · R-001 · Reload returns Ada to Catalogue; reopening My requests retrieves the stored history, including cancelled entries without actions.

Reviewed · R-002 · After cancellation, Liv’s refresh retained Birch with an enabled Approve control before Ben submitted his distinct Atlas request.

Reviewed · R-003 · History and queue display empty placeholders during loading; completed browser responses distinguish successful empty reads from transient presentation.

Reviewed · R-004 · A cancelled Atlas reservation became available for a new request with a distinct ID, while the original cancelled row remained in Ada’s history.

Reviewed · R-005 · Inventory confirms exactly three permitted changes and zero outside approved paths. Reviewed diffs contain only cancellation implementation; no schema, dependency or runner changes.

Reviewed · R-006 · Reload returns a member to Catalogue; reopening My requests showed persisted cancellation without a Cancel control for both tested titles.

Reviewed · R-007 · Reload returns Ada to the catalogue; reopening My requests showed the same request IDs and persisted cancellation statuses.

Reviewed · FINAL · Reload returns members to Catalogue; reopening My requests retrieves persisted cancellation history without action controls.
