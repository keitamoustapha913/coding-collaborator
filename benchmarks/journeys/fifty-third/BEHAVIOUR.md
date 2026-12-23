# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel pending book requests · J1, J2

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests loads authenticated history with persisted statuses in descending request-ID order.

Reviewed · R-002 · The existing active-reservation index and catalogue query exclude cancelled requests, so cancellation releases Atlas without modifying the schema or catalogue.

Reviewed · R-003 · Holding the selected cancellation POST demonstrated that Birch’s Cancel control remains enabled while Atlas is busy, before either confirmation or reload.

Reviewed · R-004 · Reload returns Ada to Catalogue; reopening My requests reveals persisted cancellation results, while Liv’s refreshed queue contains only remaining pending requests.

Reviewed · R-005 · Member reload opens Catalogue; reopening My requests then displays the persisted approved Atlas row.

Reviewed · R-006 · The existing active-reservation index and catalogue query both restrict active statuses to pending and approved, so cancellation requires no schema or catalogue changes.

Reviewed · R-007 · Reload returns members to Catalogue; reopening My requests reveals persisted cancellation and approval statuses.

Reviewed · FINAL · Reload opens Catalogue; reopening My requests reveals persisted statuses, including distinct cancelled and subsequently approved requests for the same title.
