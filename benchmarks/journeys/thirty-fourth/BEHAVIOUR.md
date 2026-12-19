# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel pending book requests · J1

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

## Cancel pending book requests · J2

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

Reviewed · R-001 · Reload returns Ada to Catalogue; reopening My requests displayed the persisted cancelled Atlas row with its original ID.

Reviewed · R-002 · After Ada signed out with /api/me returning 401, Liv’s refreshed queue displayed only Ada’s remaining pending title with Approve, matching the queue API.

Reviewed · R-003 · The session-authenticated cancellation endpoint retains the cancelled history row and releases Atlas while pending Birch and approved Coral remain reserved.

Reviewed · R-004 · Reload returns Ada to Catalogue; reopening My requests showed Birch #2 cancelled and Atlas #1 pending after the interrupted Atlas cancellation.

Reviewed · R-005 · Reloading a signed-in member opens Catalogue; reopening My requests showed approved Atlas without Cancel and pending Birch.

Reviewed · R-006 · The existing one_active index covers only pending and approved requests, so cancellation releases a book without a schema change.

Reviewed · R-007 · Reloading a signed-in member opens Catalogue; reopening My requests showed the original request IDs and persisted cancellation status.

Reviewed · FINAL · Reloading an authenticated member opens Catalogue; reopening My requests showed the persisted cancellation under its original request ID.
