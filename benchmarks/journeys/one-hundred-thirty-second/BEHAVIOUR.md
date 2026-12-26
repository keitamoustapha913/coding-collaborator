# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

R-001, R-002, R-005, R-006, R-007

Common setup · R-001, R-002, R-005, R-007 · config → build → start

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

## Member request cancellation · J2, J3

R-001, R-002, R-006, R-007

Common setup · R-001, R-002, R-007 · config → build → start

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests showed approved Birch and cancelled Atlas together with no Cancel buttons.

Reviewed · R-002 · Reloading a member session opens Catalogue; navigating back to My requests restores the stored cancellation history.

Reviewed · R-003 · Liv’s pending queue returned Ada’s Atlas ID 1 before Ben’s Birch ID 2, confirming ascending request-ID order.

Reviewed · R-004 · Inventory and source review confirm changes are confined to the three permitted files, each within its assigned responsibility.

Reviewed · R-005 · Reloading Ada’s signed-in page returns to Catalogue; opening My requests then shows the persisted approved Atlas row without Cancel.

Reviewed · R-006 · After reload, members return to Catalogue; reopening My requests reveals the persisted cancelled or approved status.

Reviewed · R-007 · Reload returns Ada to Catalogue; reopening My requests showed the persisted independent cancellation results.

Reviewed · FINAL · Reload returns members to Catalogue; reopening My requests showed the persisted cancelled history without Cancel controls.
