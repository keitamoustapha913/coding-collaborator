# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1, J2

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

## Member request cancellation · J3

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests restores the persisted cancellation while other pending entries remain actionable.

Reviewed · R-002 · Reloading a member session opens Catalogue; reopening My requests retrieves the persisted history. Both unaffected controls remained enabled after replacement approval.

Reviewed · R-003 · The cancellation endpoint identifies requests rather than books: Atlas was book 1 but request 2, and only request 2 changed.

Reviewed · R-004 · Holding both cancellation POSTs before delivery demonstrated that either request can settle first without changing the other pending row's disabled state.

Reviewed · R-005 · Reloading Ada after approval opens Catalogue; reopening My requests showed approved Atlas with zero Cancel controls.

Reviewed · R-006 · R-006 inventory reports exactly three approved files changed and zero outside scope. Reviewed supplied hunks against originals: changes are limited to cancellation handling and client state; no schema, dependency or runner modifications. R-004 verification completed with exit 0.

Reviewed · R-007 · Reserving Birch before Atlas produced Atlas request ID 2 for book ID 1, confirming cancellation targets the request rather than the book.
