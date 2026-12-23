# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

R-001, R-003, R-004, R-005

Common setup · R-001, R-003, R-004, R-005 · config → build → start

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

R-001, R-003, R-004, R-005, R-006

Common setup · R-001, R-003, R-004, R-005, R-006 · config → build → start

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

Reviewed · R-001 · Birch’s request ID was 3 while its book ID was 2, confirming cancellation targets the request rather than the book or row position.

Reviewed · R-002 · Fresh configured fixtures prevented approved reservations from contaminating later eligibility checks; cancellation-first released Atlas while approval-first retained its reservation.

Reviewed · R-003 · Reload returns Ada to Catalogue; reopening My requests showed the independently persisted statuses for Atlas and Birch.

Reviewed · R-004 · Reload returns the signed-in member to Catalogue; reopening My requests displays the persisted cancelled history without row actions.

Reviewed · R-005 · After member reload, opening My requests restores the persisted history; a completed sign-out was confirmed by a 401 response before the librarian refreshed.

Reviewed · R-006 · Reloading Ada’s signed-in page returns to Catalogue; reopening My requests shows the persisted approved row without Cancel.

Reviewed · R-007 · Inventory and permitted-file source comparisons confirm only approved cancellation changes.

Reviewed · R-008 · Reload returns members to Catalogue; reopening My requests showed the persisted cancelled entry without actions for both titles.
