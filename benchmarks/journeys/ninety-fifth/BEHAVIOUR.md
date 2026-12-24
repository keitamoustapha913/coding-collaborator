# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

R-001, R-002, R-004, R-005

Common setup · R-001, R-002, R-004, R-005 · config → build → start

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

## Member request cancellation · J2

R-001, R-002, R-004, R-005, R-006

Common setup · R-001, R-002, R-004, R-005, R-006 · config → build → start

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

Reviewed · R-001 · Holding Atlas cancellation before delivery leaves Birch’s Cancel enabled; after success only Atlas loses its action.

Reviewed · R-002 · Reload returns the member to Catalogue; reopening My requests reveals the persisted cancellation history.

Reviewed · R-003 · Cancellation uses the request ID, not the book ID: cancelling request 2 released Atlas book 1 while retaining its cancelled history record.

Reviewed · R-004 · A held cancellation response can leave Atlas visibly pending and busy while authenticated history already records the same request ID as cancelled.

Reviewed · R-005 · A stale librarian approval returns 409 and automatically refreshes the queue without reversing cancellation or disabling unrelated pending approvals.

Reviewed · R-006 · The pending history row keeps a 14px title/status gap while the group’s automatic right margin places the enabled Cancel button farther right on the same centered row.

Reviewed · R-007 · The cancellation route uses the existing request status column; no schema or runner change was needed.

Reviewed · R-008 · Reload returns members to Catalogue; reopening My requests showed persisted cancellation for both Atlas and Birch.

Reviewed · FINAL · Reload returns members to Catalogue; reopening My requests showed the retained cancellation and unchanged request IDs.
