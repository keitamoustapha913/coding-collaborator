# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel pending book requests · J1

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

## Cancel pending book requests · J2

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

Reviewed · R-001 · Reload returns a signed-in member to Catalogue; reopening My requests displays persisted request statuses in descending request-ID order.

Reviewed · R-002 · After reload, Ada returns to Catalogue; reopening My requests shows persisted per-request cancellation results.

Reviewed · R-003 · The mounted cancellation endpoint returns the original request ID with cancelled status after commit; repeated cancellation returns 409 without changing the released reservation.

Reviewed · R-004 · Reload returns members to Catalogue; reopening My requests restores the original cancelled request ID even after another member borrows the same book.

Reviewed · R-005 · Reload returns a signed-in member to Catalogue; reopening My requests showed Ada’s cancelled Atlas ID 1 and Ben’s approved Atlas ID 2 in their respective accounts.

Reviewed · R-006 · Reloading Ada’s signed-in page returns to Catalogue; reopening My requests showed the approved Atlas reservation without Cancel.

Reviewed · R-007 · Scope audit passes. The three permitted diffs contain only the approved implementation changes.
