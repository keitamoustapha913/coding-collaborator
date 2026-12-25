# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1, J2, J3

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

Reviewed · R-001 · After reload, signed-in members return to Catalogue and must reopen My requests to inspect stored history.

Reviewed · R-002 · Reload returns members to Catalogue; reopening My requests showed the persisted independent cancellation results.

Reviewed · R-003 · The existing member dependency returns 401 for a signed-out caller and 403 for a librarian before cancellation can mutate a request.

Reviewed · R-004 · Reload returns Ada to Catalogue; reopening My requests showed the same descending request IDs and persisted cancelled status.

Reviewed · R-005 · Reloading a member session opens Catalogue; navigating to My requests restores the persisted request history.

Reviewed · R-006 · Reloading Ada’s signed-in page opened Catalogue; selecting My requests showed the persisted approved Atlas row without Cancel.

Reviewed · R-007 · The existing one_active index covers only pending and approved requests, so cancelled rows require no schema change.

Reviewed · R-008 · Reload returns signed-in members to Catalogue; reopening My requests reveals persisted cancellation or approval without a Cancel action.

Reviewed · R-009 · The stateful ASGI session authenticated all three actors successfully without an explicit Host header.

Reviewed · FINAL · Reload returns signed-in members to Catalogue; reopening My requests reveals persisted cancellation and approval states.
