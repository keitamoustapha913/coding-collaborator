# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel pending book requests · J1

R-001, R-002, R-004, R-007

Common setup · R-001, R-002, R-004 · config → build → start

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

R-001, R-002, R-005, R-007

Common setup · R-001, R-002, R-005 · config → build → start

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

Reviewed · R-001 · Reload returns signed-in members to Catalogue; reopening My requests retrieves persisted history, including cancelled entries without actions.

Reviewed · R-002 · The member request flow ends on My requests; returning to Catalogue makes the next title’s Request control available.

Reviewed · R-003 · A cancelled request remains in member history while its book becomes available; a subsequent approval returns 409 and cannot restore the reservation.

Reviewed · R-004 · Reload returns Ada to Catalogue; reopening My requests shows persisted cancellation results and independent pending controls.

Reviewed · R-005 · Reloading Ada’s signed-in page returns to Catalogue; reopening My requests showed approved Atlas without Cancel.

Reviewed · R-006 · The existing one_active index reserves only pending and approved requests, so cancellation requires no schema change.

Reviewed · R-007 · After reload, reopening My requests showed cancelled history without Cancel for both Atlas and Birch; Liv’s refreshed queue was empty before Ben requested each title.

Reviewed · FINAL · Reload returns a signed-in member to Catalogue; reopening My requests showed persisted cancelled or approved entries without Cancel.
