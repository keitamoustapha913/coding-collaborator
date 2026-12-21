# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel pending book requests · J1

R-001, R-002, R-005, R-006

Common setup · R-001, R-002, R-006 · config → build → start

Possible initial view · Catalogue · selecting again may not refresh (ui/main.tsx line 16)

View selector · My requests · selecting again may not refresh (ui/main.tsx line 17)

Test example · ada reloads → click My requests (tests/journey.mjs line 40)

Test example · current reloads → click My requests (tests/journey.mjs line 57)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 29)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 44)

Test example · ben · reload → wait for Request (tests/journey.mjs line 47)

Test example · page · click Sign in → wait for Sign out (tests/journey.mjs line 13)

Test example · p · click Request → wait for visible text (tests/journey.mjs line 18)

Test example · p · click My requests → wait for visible text (tests/journey.mjs line 20)

## Cancel pending book requests · J2

R-001, R-002, R-006, R-007

Common setup · R-001, R-002, R-006, R-007 · config → build → start

Possible initial view · Catalogue · selecting again may not refresh (ui/main.tsx line 16)

View selector · My requests · selecting again may not refresh (ui/main.tsx line 17)

Test example · ada reloads → click My requests (tests/journey.mjs line 40)

Test example · current reloads → click My requests (tests/journey.mjs line 57)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 29)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 44)

Test example · ben · reload → wait for Request (tests/journey.mjs line 47)

Test example · page · click Sign in → wait for Sign out (tests/journey.mjs line 13)

Test example · p · click Request → wait for visible text (tests/journey.mjs line 18)

Test example · p · click My requests → wait for visible text (tests/journey.mjs line 20)

Reviewed · R-001 · Reload returns a signed-in member to Catalogue; reopening My requests displays persisted history with the original request IDs.

Reviewed · R-002 · After cancellation, refreshing Liv’s queue omits the cancelled ID, while the next borrower receives a distinct request ID and the original member retains cancelled history.

Reviewed · R-003 · The cancellation endpoint derives ownership from the authenticated member session; a caller-supplied owner override cannot cancel another member's pending request.

Reviewed · R-004 · The existing schema limits active reservations to pending and approved requests, so cancellation requires no schema change.

Reviewed · R-005 · For both Atlas and Birch, reopening My requests after reload showed Ada’s cancelled entry without Cancel, while Ben could request the released book.

Reviewed · R-006 · A committed Atlas cancellation can remain visibly pending and disabled until its response arrives, while Birch completes independently. Reloading and reopening My requests confirms both stored outcomes.

Reviewed · R-007 · Reloading an authenticated member page opens Catalogue; reopening My requests displays the persisted approved Atlas row without Cancel.

Reviewed · FINAL · An explicit browser context supports two authenticated Ada views; a stale cancellation returned 409 and reconciled to the original cancelled request without duplicate rows.
