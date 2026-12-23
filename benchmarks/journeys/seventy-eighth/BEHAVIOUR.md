# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1, J2, J3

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

Reviewed · R-001 · Reload returns the signed-in member to Catalogue; reopening My requests showed the persisted cancellation and no remaining Cancel action.

Reviewed · R-002 · Reload returns members to Catalogue; reopening My requests retrieves the persisted cancelled history.

Reviewed · R-003 · Cancellation retains the original request in member history while releasing its book and removing only that request from the pending queue.

Reviewed · R-004 · Reload returns members to Catalogue; reopening My requests retrieves persisted request statuses.

Reviewed · R-005 · The member-filtered history requires combining both members’ records to verify the complete request inventory; the rejected Coral request preserved [1] unchanged.

Reviewed · R-006 · The existing one_active index already limits reservations to pending and approved requests, so cancellation requires no schema change.

Reviewed · R-007 · After reload, members reopened My requests to confirm cancelled history; Liv's refreshed queue was empty for both Atlas and Birch.

Reviewed · R-008 · The pending-state guards preserve the first committed transition: both stale cancellation and stale approval returned 409 without changing the winning state.
