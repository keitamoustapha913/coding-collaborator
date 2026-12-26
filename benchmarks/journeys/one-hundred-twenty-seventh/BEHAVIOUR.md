# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel a pending book request · J1, J2

R-001, R-002, R-004, R-005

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

## Cancel a pending book request · J3

R-002, R-006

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

Reviewed · R-001 · Ada’s loaded empty history displays My requests and No requests yet with no request rows or Cancel controls.

Reviewed · R-002 · After reload, the member returns to Catalogue; reopening My requests shows persisted cancellation and approval statuses.

Reviewed · R-003 · After Ada cancelled Atlas request 1, Ben could reserve Atlas as request 3 while Birch request 2 remained pending and Ada’s cancelled history persisted.

Reviewed · R-004 · Reload returns Ada to Catalogue; reopening My requests restores the stored cancelled rows without controls.

Reviewed · R-005 · Cancelled requests remain in member history but no longer participate in the active reservation index or pending queue.

Reviewed · R-006 · The account name is a direct navigation text node; its Range rectangle accurately measures its position beside Catalogue.

Reviewed · R-007 · Only the three permitted files changed. Reviewed hunks stay within assigned responsibilities; no schema, dependency or runner changes.

Reviewed · R-008 · Reload returns members to Catalogue; reopening My requests and waiting for rendered rows confirms persisted cancellation and approval statuses.

Reviewed · FINAL · Reload returns members to Catalogue; reopening My requests reveals persisted cancellation or approval without a Cancel control.
