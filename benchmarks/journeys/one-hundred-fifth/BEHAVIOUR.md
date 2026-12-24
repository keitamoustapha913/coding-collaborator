# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

R-001, R-002, R-003, R-004, R-008

Common setup · R-001, R-002, R-003, R-004 · config → build → start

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

R-001, R-002, R-003, R-004, R-006, R-008

Common setup · R-001, R-002, R-003, R-004, R-006 · config → build → start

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

Reviewed · R-001 · Authenticated /mine returned only Ada’s Atlas ID 1 and Ben’s Birch ID 2 in their respective browser contexts.

Reviewed · R-002 · Reload returns members to Catalogue; reopening My requests showed both cancellation results persisted independently.

Reviewed · R-003 · Reload returns a signed-in member to Catalogue; reopening My requests retrieves the persisted history in descending request-ID order.

Reviewed · R-004 · Reload returns members to Catalogue; reopening My requests showed Ada’s cancelled Atlas #1 separately from Ben’s approved Atlas #3.

Reviewed · R-005 · Cancelled Atlas remained in Ada’s history while becoming available for Ben to reserve under a new request ID.

Reviewed · R-006 · The history navigation text includes the member name: AdaCatalogueMy requestsSign out. It appears between Chapter House and My requests.

Reviewed · R-007 · The existing partial unique index covers only pending and approved requests, so cancellation releases a book without a schema change.

Reviewed · R-008 · Reload returns members to Catalogue; reopening My requests showed the persisted cancelled entry without a Cancel action for both Atlas and Birch.

Reviewed · FINAL · Reload returns signed-in members to Catalogue; reopening My requests showed both persisted cancellations after the pending-409 recovery.
