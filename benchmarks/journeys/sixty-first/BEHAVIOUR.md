# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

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

## Member request cancellation · J2

R-001, R-006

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

## Member request cancellation · J3

R-004, R-005

Common setup · R-004, R-005 · config → build → start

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

Reviewed · R-001 · After a cancellation conflict, the row alert can appear before authenticated history reconciliation finishes and Cancel becomes enabled.

Reviewed · R-002 · After Liv approves Atlas, Ada’s stale cancellation returns 409 and reconciles to approved without Cancel while retaining the row-specific failure alert.

Reviewed · R-003 · The cancellation endpoint uses request IDs, and a previously queued approval returns 409 after the owner successfully cancels that request.

Reviewed · R-004 · Reload opens Catalogue; reopening My requests restores the authenticated history with cancelled entries intact.

Reviewed · R-005 · The queue and catalogue load on mount; reloading existing sessions exposed newly created requests and released availability.

Reviewed · R-006 · Reloading an authenticated member returns to Catalogue; opening My requests then shows the persisted approved Atlas row without Cancel.

Reviewed · R-007 · R-007 source audit passes. The inventory reports exactly three permitted changes; source inspection confirms cancellation-only additions without schema, dependency, runner or unrelated functionality changes.

Reviewed · R-008 · Reloading a member session opens Catalogue; navigating to My requests restores the persisted cancellation and approval history.

Reviewed · FINAL · Reloading an authenticated member opens Catalogue; reopening My requests shows the persisted cancellation or approval without a Cancel action.
