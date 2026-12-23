# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

R-001, R-003, R-004, R-005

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

## Member request cancellation · J2

R-001, R-003, R-004, R-005, R-006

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests showed persisted statuses and Cancel only on pending entries.

Reviewed · R-002 · A cancelled request remains in its owner's history while releasing its book; a later request for the same book receives a distinct ID.

Reviewed · R-003 · Reload returns members to Catalogue; reopening My requests showed the persisted request statuses and restored controls only for pending rows.

Reviewed · R-004 · Reload returns Ada to Catalogue; reopening My requests restores the same request IDs and statuses, with Cancel available only on pending rows.

Reviewed · R-005 · Liv’s rendered queue followed request IDs [1,2] → [2] → [2,3] → [2], preserving Birch while Atlas was cancelled and reissued.

Reviewed · R-006 · After logout and reload, session lookup returned 401; signing Ada back in and reopening My requests retained approved Atlas #1.

Reviewed · R-007 · The existing one_active index covers only pending and approved requests, so cancellation requires no schema modification.

Reviewed · R-008 · Reload returns members to Catalogue; reopening My requests restores persisted statuses and exposes Cancel only for pending requests.
