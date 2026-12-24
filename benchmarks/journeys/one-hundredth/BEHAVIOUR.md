# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

R-001, R-002, R-003

Common setup · R-001, R-002, R-003 · config → build → start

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

Reviewed · R-001 · Reload returns the signed-in member to Catalogue; reopening My requests restores the stored history in descending request-ID order.

Reviewed · R-002 · Reload returns Ada to Catalogue; reopening My requests shows persisted history in descending request-ID order.

Reviewed · R-003 · Reloading a member session opens Catalogue; selecting My requests restores the persisted history, including distinct cancelled and approved request IDs.

Reviewed · R-004 · The runner-configured fixtures supported separate authenticated sessions and committed snapshot reads; all five observed scratch SQLite files disappeared before controller cleanup.

Reviewed · R-005 · Reloading an authenticated member returns to Catalogue; My requests must be reopened to inspect approved history.

Reviewed · R-006 · R-006 passes. The full inventory reports exactly three modified files, with no additions, removals or outside-scope changes. The supplied diffs are confined to cancellation handling, its typed client and member-row interaction.

Reviewed · R-007 · Reloading a signed-in member opens Catalogue; reopening My requests reveals persisted history in descending request-ID order.

Reviewed · FINAL · Reloading an authenticated member opens Catalogue; reopening My requests reveals persisted history in descending request-ID order.
