# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel pending book requests · J1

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

## Cancel pending book requests · J2

R-001, R-005, R-007

Common setup · R-001, R-005 · config → build → start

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

## Cancel pending book requests · J3

R-004, R-007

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests retrieves the signed-in member’s persisted history.

Reviewed · R-002 · Reload returns Ada to Catalogue; reopening My requests shows persisted statuses independently of the preceding response delivery order.

Reviewed · R-003 · The cancellation endpoint uses the authenticated member session; caller-supplied ownership cannot override it, and both out-of-range SQLite IDs return 409 without mutation.

Reviewed · R-004 · Reloading Ben’s catalogue after Ada requests a book retrieves its Reserved state; clicking Catalogue while already there does not trigger a fresh read.

Reviewed · R-005 · After a member reloads, Catalogue opens; selecting My requests displays the saved approved status without Cancel.

Reviewed · R-006 · R-006 inventory reports exactly three approved changed files and zero outside-scope edits. Their supplied contents implement cancellation only; no embedded schema, dependency or runner changes.

Reviewed · R-007 · Reload returns members to Catalogue; reopening My requests shows persisted cancellation or approval without a Cancel control.

Reviewed · FINAL · Reload returns members to Catalogue; reopening My requests retrieves persisted statuses, including cancelled and approved rows without Cancel controls.
