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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests retrieves persisted history. A held successful cancellation response leaves Cancel disabled and visibly labelled Cancelling… until delivery.

Reviewed · R-002 · Reload returns Ada to Catalogue; reopening My requests showed the persisted per-request statuses.

Reviewed · R-003 · Request identifiers differ from book identifiers: cancelling Ada’s request 1 released book 3 while retaining the cancelled history row.

Reviewed · R-004 · Member reload returns to Catalogue; reopening My requests showed Ada’s cancelled Atlas and pending Birch alongside Ben’s independently approved reservation.

Reviewed · R-005 · After approval, reopening My requests showed approved Atlas without actions, and refreshing Ben's catalogue while Ada remained signed in showed Reserved without Request.

Reviewed · R-006 · The existing one_active index covers only pending and approved requests, so cancellation requires no schema change.

Reviewed · R-007 · Cancelling Ada’s replacement request 5 released book 1 while request 6 remained pending and book 2 stayed reserved.
