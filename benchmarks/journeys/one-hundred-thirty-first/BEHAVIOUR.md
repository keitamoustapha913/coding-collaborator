# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1, J2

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

## Member request cancellation · J3

R-001, R-002, R-004, R-005, R-006

Common setup · R-001, R-002, R-004, R-005, R-006 · config → build → start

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests renders fresh history. The empty loading placeholder is identical to the completed empty presentation.

Reviewed · R-002 · S10 confirmed that an interrupted history reconciliation preserves the Atlas cancellation alert, restores both pending controls and permits successful retry without reload.

Reviewed · R-003 · Separate authenticated ASGI callers confirmed that cancelling one owned pending request releases only its book while preserving another pending reservation.

Reviewed · R-004 · Reload returns Ada to Catalogue; reopening My requests shows persisted cancelled records with their original IDs and no actions.

Reviewed · R-005 · A stale librarian approval returns 409 with “Request no longer pending”; the queue automatically removes the cancelled row and restores usable approval controls for other pending requests.

Reviewed · R-006 · Reloading a signed-in member opens Catalogue and fetches /books; selecting My requests then fetches /mine.

Reviewed · R-007 · The 19-file inventory retained all original paths, with only the three approved cancellation implementation files modified.

Reviewed · R-008 · Reload opens Catalogue; reopening My requests shows persisted cancelled history without a Cancel action.

Reviewed · FINAL · Reloading a signed-in member opens Catalogue; reopening My requests retrieves persisted request IDs, statuses and eligible controls.
