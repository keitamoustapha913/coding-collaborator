# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

R-001, R-002, R-003, R-005, R-008

Common setup · R-001, R-002, R-003, R-005 · config → build → start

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

R-001, R-003, R-008

Common setup · R-001, R-003 · config → build → start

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

Reviewed · R-001 · With Ben requesting Birch first, Ada’s Atlas request ID was 2 while its book ID was 1; cancellation correctly submitted request 2.

Reviewed · R-002 · Reload returns members to Catalogue; reopening My requests fetches fresh member-filtered history in descending request-ID order.

Reviewed · R-003 · The cancellation button retains the accessible name Cancel while its visible text changes to Cancelling… and only that request’s control is disabled.

Reviewed · R-004 · A cancelled request remains in member history while the released book can receive a distinct pending request ID.

Reviewed · R-005 · A failed Atlas cancellation displayed “Cancellation failed” and restored its Cancel button without clearing Birch’s busy state or completed cancellation.

Reviewed · R-006 · Reloading Ada’s session requires reopening My requests to inspect approved history; Atlas remains Reserved in both members’ catalogues.

Reviewed · R-007 · Inventory confirms exactly three approved files changed; source review confirms changes remain within approved responsibilities.

Reviewed · R-008 · After reload, members reopen My requests to see persisted cancellation; Liv’s refreshed queue is empty and Ben can request the released title.

Reviewed · FINAL · Reload returns members to Catalogue; reopening My requests retrieves persisted history in descending request-ID order.
