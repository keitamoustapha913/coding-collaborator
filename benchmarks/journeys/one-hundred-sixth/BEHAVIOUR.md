# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1, J2, J3

R-001, R-002, R-003

Common setup · R-001, R-002, R-003 · config → build → start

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests retrieves persisted history through the authenticated history read.

Reviewed · R-002 · A stale approval returns 409 and automatically refreshes Liv’s queue to Ben’s pending request before manual reload.

Reviewed · R-003 · Reload returns members to Catalogue; reopening My requests showed the persisted request statuses in descending request order.

Reviewed · R-004 · After Ada cancels Atlas, her history retains the cancelled request while Liv’s queue contains only Ben’s pending Coral.

Reviewed · R-005 · Reloading an authenticated member session returns to Catalogue; reopening My requests reveals the persisted approved entry without Cancel.

Reviewed · R-006 · R-006 inventory confirms exactly three permitted files changed, with no additions or removals. Source inspection confirms cancellation-only integration; schema, dependencies, other pages and runner remain unchanged.

Reviewed · R-007 · Reload returns authenticated members to Catalogue; reopening My requests showed persisted cancellation without a Cancel control for both titles.

Reviewed · FINAL · Separate disposable S3 server runs both started with empty history and queue; each assigned Ada request 1 and Ben request 2 without carrying history across titles.
