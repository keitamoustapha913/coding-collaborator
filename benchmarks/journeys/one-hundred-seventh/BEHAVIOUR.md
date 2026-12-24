# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Pending request cancellation · J1, J2, J3

R-001, R-002, R-004, R-007

Common setup · R-001, R-002, R-004 · config → build → start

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

Reviewed · R-001 · Chrome renders Cancelled through CSS capitalization while exact DOM text and stored status remain cancelled. Reload returns members to Catalogue before My requests is reopened.

Reviewed · R-002 · In both isolated cancellation journeys, Ada’s cancelled request retained ID 1 while Ben’s approved request received ID 2.

Reviewed · R-003 · Cancelled requests remain in member history but leave the pending queue and release their books through the existing catalogue predicate.

Reviewed · R-004 · Reload returns Ada to Catalogue; reopening My requests showed Atlas pending with enabled Cancel and Birch cancelled without actions in both branches.

Reviewed · R-005 · Reloading Ada’s signed-in page opens Catalogue; selecting My requests then displays the persisted approved Atlas without Cancel.

Reviewed · R-006 · The existing one_active index covers only pending and approved requests, so cancellation requires no schema change.

Reviewed · R-007 · Reload returns a signed-in member to Catalogue; reopening My requests reveals the persisted cancellation or approval.

Reviewed · FINAL · For both titles, Ada’s cancelled request retained ID 1 while Ben’s approved request received ID 2; Liv’s refreshed queue was empty after approval.
