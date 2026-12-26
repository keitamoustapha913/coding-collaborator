# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel pending book requests · J1

R-001, R-003, R-004, R-005, R-006, R-008

Common setup · R-001, R-003, R-004, R-005, R-006 · config → build → start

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

## Cancel pending book requests · J2, J3

R-001, R-003, R-004, R-005, R-008

Common setup · R-001, R-003, R-004, R-005 · config → build → start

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

Reviewed · R-001 · After reload, the member returns to Catalogue and must reopen My requests to inspect persisted cancellation history.

Reviewed · R-002 · Cancellation commits before success; the authenticated member determines ownership, and cancelled rows remain in history without reserving the book.

Reviewed · R-004 · Reload returns members to Catalogue; reopening My requests retrieves persisted history. During cancellation, the disabled button displays Cancelling… while retaining the accessible name Cancel.

Reviewed · R-005 · Reloading Ben’s catalogue after cancellation displayed Request for the released title and Reserved for the unaffected title in both permutations.

Reviewed · R-006 · After logout, reloading returned HTTP 401 for the current identity and left Sign in visible.
