# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1, J2

R-001, R-002, R-004, R-007

Common setup · R-001, R-002, R-004 · config → build → start

Possible initial view · Catalogue · selecting again may not refresh (ui/main.tsx line 16)

Test example · ada reloads → click My requests (tests/journey.mjs line 40)

Test example · current reloads → click My requests (tests/journey.mjs line 57)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 29)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 44)

Test example · ben · reload → wait for Request (tests/journey.mjs line 47)

Test example · page · click Sign in → wait for Sign out (tests/journey.mjs line 13)

Test example · p · click Request → wait for visible text (tests/journey.mjs line 18)

Test example · p · click My requests → wait for visible text (tests/journey.mjs line 20)

## Member request cancellation · J3

R-001, R-002, R-004, R-005, R-007

Common setup · R-001, R-002, R-004, R-005 · config → build → start

Possible initial view · Catalogue · selecting again may not refresh (ui/main.tsx line 16)

Test example · ada reloads → click My requests (tests/journey.mjs line 40)

Test example · current reloads → click My requests (tests/journey.mjs line 57)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 29)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 44)

Test example · ben · reload → wait for Request (tests/journey.mjs line 47)

Test example · page · click Sign in → wait for Sign out (tests/journey.mjs line 13)

Test example · p · click Request → wait for visible text (tests/journey.mjs line 18)

Test example · p · click My requests → wait for visible text (tests/journey.mjs line 20)

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests restores the authenticated history, including cancelled entries.

Reviewed · R-002 · Reload returns Ada to Catalogue; reopening My requests showed persisted cancellation statuses and cleared transient row errors.

Reviewed · R-003 · The mounted API preserves cancelled requests in member history while excluding them from the pending queue and releasing their books for distinct reservations.

Reviewed · R-004 · The pending queue orders entries by ascending request ID: Ada’s Birch #2 precedes Ben’s replacement Atlas #3.

Reviewed · R-005 · After reload, Ada opened My requests to see approved Atlas without Cancel; Catalogue still showed Reserved without Request.

Reviewed · R-006 · R-006 passes. The inventory reports exactly three approved changed files, and their supplied contents implement only cancellation routing, client handling and row interaction.

Reviewed · R-007 · The runner creates isolated Chrome contexts and disposable SQLite storage; the independent ASGI child confirmed cancellation in SQLite and exited 0 with empty stdout before cleanup.

Reviewed · FINAL · Reload returns members to Catalogue; after cancellation-first conflict, Ben’s refreshed Atlas showed availability 1 with an enabled Request.
