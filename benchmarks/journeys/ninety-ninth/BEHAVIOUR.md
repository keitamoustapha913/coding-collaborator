# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel pending book requests · J1, J2

R-001, R-004

Common setup · R-001, R-004 · config → build → start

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

R-001, R-004, R-005

Common setup · R-001, R-004, R-005 · config → build → start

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests showed retained cancelled entries without Cancel. S7 also confirmed Atlas request ID 2 was submitted rather than book ID 1.

Reviewed · R-003 · The existing member dependency uses session identity: a foreign-owner body claim returned 409, while signed-out and librarian attempts returned 401 and 403 respectively.

Reviewed · R-004 · After a stale approval returns HTTP 409, Liv’s queue automatically refreshes and leaves the unrelated Birch approval enabled without a reload.

Reviewed · R-005 · Reloading a signed-in member opens Catalogue; My requests must be reopened to inspect persisted history.

Reviewed · R-006 · The existing catalogue query and partial unique index both exclude cancelled requests, so cancellation requires no schema or catalogue modification.

Reviewed · R-007 · After cancellation, the original request remains cancelled while a new request for the same book can be approved for another member.
