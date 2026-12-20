# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

R-001, R-002, R-003, R-005, R-008

Common setup · R-001, R-002, R-003, R-005, R-008 · config → build → start

Possible initial view · Catalogue · selecting again may not refresh (ui/main.tsx line 16)

Test example · ada reloads → click My requests (tests/journey.mjs line 40)

Test example · current reloads → click My requests (tests/journey.mjs line 57)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 29)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 44)

Test example · ben · reload → wait for Request (tests/journey.mjs line 47)

Test example · page · click Sign in → wait for Sign out (tests/journey.mjs line 13)

Test example · p · click Request → wait for visible text (tests/journey.mjs line 18)

Test example · p · click My requests → wait for visible text (tests/journey.mjs line 20)

## Member request cancellation · J2

R-001, R-002, R-003, R-006

Common setup · R-001, R-002, R-003, R-006 · config → build → start

Possible initial view · Catalogue · selecting again may not refresh (ui/main.tsx line 16)

Test example · ada reloads → click My requests (tests/journey.mjs line 40)

Test example · current reloads → click My requests (tests/journey.mjs line 57)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 29)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 44)

Test example · ben · reload → wait for Request (tests/journey.mjs line 47)

Test example · page · click Sign in → wait for Sign out (tests/journey.mjs line 13)

Test example · p · click Request → wait for visible text (tests/journey.mjs line 18)

Test example · p · click My requests → wait for visible text (tests/journey.mjs line 20)

Reviewed · R-001 · Reload returns a signed-in member to Catalogue; reopening My requests showed the persisted Atlas status without Cancel for both final states.

Reviewed · R-002 · Reload returns members to Catalogue; reopening My requests retrieves the retained cancelled history.

Reviewed · R-003 · The completed catalogue and queue GETs both returned HTTP 200 with empty arrays before their unchanged empty views were inspected.

Reviewed · R-004 · Separate authenticated ASGI sessions confirmed that Ada’s cancelled Atlas row remains intact after Ben reserves the same book and Liv approves his distinct request.

Reviewed · R-005 · After a genuine cancellation conflict, Atlas remained pending with enabled Cancel until reloading and reopening My requests showed approved without Cancel.

Reviewed · R-006 · Reloading Ada’s authenticated session opens Catalogue; reopening My requests shows approved Atlas without Cancel.

Reviewed · R-007 · The existing schema and catalogue already restrict active reservations to pending and approved statuses, so cancellation requires no schema or catalogue edit.

Reviewed · R-008 · Reloading opens Catalogue; reopening My requests showed Ada’s original cancelled request unchanged after Ben’s distinct request was approved for either title.
