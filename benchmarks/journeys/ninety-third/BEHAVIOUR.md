# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel pending book requests · J1, J2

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

## Cancel pending book requests · J3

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

Reviewed · R-001 · Reload returns a signed-in member to Catalogue; reopening My requests retrieves persisted history.

Reviewed · R-002 · The librarian queue displays Queue empty even while its GET is pending; the settled empty response was confirmed separately.

Reviewed · R-003 · Request IDs differ from book IDs: Ada’s request 2 referenced book 3, and cancellation preserved its historical identity.

Reviewed · R-004 · After reload, Ada returns to Catalogue; reopening My requests retrieves the stored request statuses.

Reviewed · R-005 · Reloading an authenticated member returns to Catalogue; opening My requests again shows the persisted approved Atlas request without Cancel.

Reviewed · R-006 · The existing one_active index covers only pending and approved requests, so cancellation releases a book without a schema migration.

Reviewed · R-007 · After overlapping cancellation failure, authenticated history and the no-retry reload both showed Atlas pending and Birch cancelled, with only Atlas in Liv’s queue.

Reviewed · FINAL · Reload returns an authenticated member to Catalogue; reopening My requests displays persisted cancellation history.
