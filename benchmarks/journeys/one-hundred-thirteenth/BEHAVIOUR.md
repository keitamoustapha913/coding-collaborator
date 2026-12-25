# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1, J2

R-001, R-002, R-003, R-005

Common setup · R-001, R-002, R-003, R-005 · config → build → start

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

R-001, R-002, R-003, R-005, R-006

Common setup · R-001, R-002, R-003, R-005, R-006 · config → build → start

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests retrieves persisted cancelled and approved entries without actions.

Reviewed · R-002 · The My requests view preserves per-request feedback across concurrent completions; after reload, reopening My requests showed both cancellations persisted.

Reviewed · R-003 · Reload returns members to Catalogue; reopening My requests confirmed persisted terminal status without cancellation controls.

Reviewed · R-004 · Atlas request 2 referenced book 1; cancellation by request ID retained cancelled history and left pending queue IDs 3 and 4 intact.

Reviewed · R-005 · Reloading a member session opens Catalogue; selecting My requests again shows persisted cancellation history.

Reviewed · R-006 · After sign-out, Ada saw Sign in and protected access returned 401 both immediately and after reload.

Reviewed · R-007 · Inventory and source inspection confirm only the three permitted files changed.

Reviewed · R-008 · After reload, reopening My requests showed both cancellations persisted without controls, including when Birch completed before Atlas.

Reviewed · FINAL · Reload returns members to Catalogue; reopening My requests showed persisted cancelled entries without actions in both completion orders.
