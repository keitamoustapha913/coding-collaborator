# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1, J2

R-001, R-002, R-004

Common setup · R-001, R-002, R-004 · config → build → start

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

## Member request cancellation · J3

R-001, R-002, R-005

Common setup · R-001, R-002, R-005 · config → build → start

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

Reviewed · R-001 · Reload returns a signed-in member to Catalogue; reopening My requests displays the persisted request statuses.

Reviewed · R-002 · The authenticated catalogue exposes available; Birch returned 0 while Atlas cancellation was held and remained reserved after release.

Reviewed · R-003 · The existing member session identifies the cancellation owner; committed cancellation of Atlas request 1 restored availability to 1 without affecting Ben’s pending Birch request.

Reviewed · R-004 · Reopening My requests after reload renders the heading before the asynchronously loaded history rows.

Reviewed · R-005 · After an aborted initial history fetch, navigating through Catalogue and reopening My requests restored pending Atlas with its original ID and cleared the alert.

Reviewed · R-006 · The existing one_active index and catalogue query reserve only pending and approved requests, so cancelled history releases availability without schema changes.

Reviewed · R-007 · After reload, members return to Catalogue; reopening My requests displays persisted statuses once history loads.

Reviewed · FINAL · Reload returns members to Catalogue; reopening My requests displays persisted statuses after the history fetch completes.
