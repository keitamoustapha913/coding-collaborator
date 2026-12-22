# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel pending book requests · J1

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

## Cancel pending book requests · J2

R-001, R-002, R-004, R-005

Common setup · R-001, R-002, R-004, R-005 · config → build → start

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests restores the retained cancellation and its zero-action article.

Reviewed · R-002 · Reload returns Ada to Catalogue; reopening My requests showed the persisted independent cancellation states.

Reviewed · R-003 · Cancelled Atlas ID 1 remained in history while a new reservation received ID 4; approval of ID 4 kept Atlas reserved.

Reviewed · R-004 · For both titles, fresh member-history reads immediately after a duplicate 409 retained Ada’s cancelled ID 1 and Ben’s approved ID 2.

Reviewed · R-005 · The queue and history initially render empty messages before their list responses arrive; the repaired checks confirmed both application GETs returned 200 and [] before inspecting the empty views.

Reviewed · R-006 · The existing schema and catalogue already restrict active reservations to pending and approved statuses, so cancellation requires no schema or catalogue changes.

Reviewed · R-007 · The runner initializes its own database at startup; a distinct temporary SQLite path allowed the independent ASGI fixture to initialize once and complete all row comparisons.

Reviewed · FINAL · Reload returns members to Catalogue; reopening My requests showed Ada's cancelled IDs 1 and 3 alongside Ben's distinct approved IDs 2 and 4.
