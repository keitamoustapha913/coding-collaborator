# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

R-001, R-002, R-004, R-007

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

## Member request cancellation · J2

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests retrieves persisted history, including cancelled entries without actions.

Reviewed · R-002 · A stale approval returned HTTP 409 with visible Request no longer pending feedback and automatically refreshed Liv’s queue to Ben’s distinct pending request.

Reviewed · R-003 · The existing member dependency supplies the authenticated owner, and cancellation commits before returning the selected ID with cancelled status.

Reviewed · R-004 · After an interrupted Atlas cancellation, Birch can be cancelled without reloading; Atlas remains pending and retryable even after reload.

Reviewed · R-005 · The failed sign-in form recovered in the same Chrome context: Catalogue opened and /api/me changed from 401 to 200 for Ada.

Reviewed · R-006 · Inventory reports exactly three approved files changed and zero outside approved writes. Source comparisons confirm cancellation route, authenticated client/status handling, and row-state controls only.

Reviewed · R-007 · Reload returns members to Catalogue; reopening My requests shows persisted cancelled history without a Cancel action.

Reviewed · FINAL · R-001 recorded immediate recovery after interruption and controlled conflict, while a real approval-first conflict reconciled the stale member view to approved without Cancel before reload.
