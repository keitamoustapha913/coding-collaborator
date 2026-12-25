# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

R-001, R-002, R-005, R-006

Common setup · R-001, R-002, R-005, R-006 · config → build → start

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests displays persisted cancellation and approval statuses.

Reviewed · R-002 · After a stale approval returns 409, Liv sees “Request no longer pending” and the automatic queue refresh retains unrelated approvable requests.

Reviewed · R-003 · The disposable ASGI check completed with separate authenticated sessions and fresh SQLite snapshots confirming committed cancellation and unchanged conflict states.

Reviewed · R-004 · The existing one_active index and catalogue availability predicate exclude cancelled requests, so cancellation requires no schema or catalogue changes.

Reviewed · R-005 · Reload returns members to Catalogue; reopening My requests reveals persisted cancellation history.

Reviewed · R-006 · Reload returns Ada to Catalogue; reopening My requests showed both cancelled rows without Cancel controls in every recovery run.

Reviewed · R-007 · Reloading Ada’s authenticated page opens Catalogue; selecting My requests restores the approved Atlas row without actions.
