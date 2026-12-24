# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1, J2

R-001, R-002, R-004, R-005, R-008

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

## Member request cancellation · J3

R-001, R-006, R-008

Common setup · R-001, R-006 · config → build → start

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests showed persisted cancellation and approval without Cancel controls.

Reviewed · R-002 · After reload, Ada returns to Catalogue; reopening My requests showed pending Atlas with enabled Cancel and cancelled Birch without an action.

Reviewed · R-003 · Cancellation uses the signed-in member identity; caller-supplied ownership cannot override it, and committed cancellations cannot subsequently be approved.

Reviewed · R-004 · Reload returns members to Catalogue; reopening My requests showed Ada’s original cancelled Atlas ID 1 without actions even after Ben’s approval.

Reviewed · R-005 · A stale approval returns 409 and automatically refreshes Liv’s queue without overwriting the cancelled request.

Reviewed · R-006 · After sign-out, the reload session lookup returned 401 before the original form and absence of navigation and history were confirmed.

Reviewed · R-007 · Inventory reports exactly three permitted changes and zero outside approved writes. Source comparison confirms cancellation-only responsibilities; schema, runner and other protected files remain unchanged.

Reviewed · R-008 · Reload returns members to Catalogue; reopening My requests showed Ada’s original cancelled Atlas entry without actions even after Ben’s approval.

Reviewed · FINAL · After Atlas cancellation, Liv’s refreshed queue retained Ada’s enabled Birch approval; approving its original ID preserved Ada’s cancelled Atlas record.
