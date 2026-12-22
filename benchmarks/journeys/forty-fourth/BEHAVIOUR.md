# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel pending book requests · J1, J2, J3

R-001, R-002, R-007

Common setup · R-001, R-002, R-007 · config → build → start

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

Reviewed · R-001 · Reload returns a signed-in member to Catalogue; reopening My requests retrieves persisted history, including cancelled entries.

Reviewed · R-002 · Reloading a member session opens Catalogue; navigating to My requests reveals the persisted request history and original identifiers.

Reviewed · R-004 · The authenticated member controls cancellation eligibility; a caller-supplied owner cannot override the session identity.

Reviewed · R-005 · R-005 scope audit passed. Inventory and source comparisons confirm only the three permitted files changed, within their assigned responsibilities.

Reviewed · R-006 · Reload returns members to Catalogue; reopening My requests showed the persisted cancelled status, while Liv’s refreshed queue was empty.

Reviewed · R-007 · Reload returns Ada to Catalogue; reopening My requests showed the persisted request statuses in descending ID order.
