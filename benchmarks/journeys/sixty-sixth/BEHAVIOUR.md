# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1, J2

R-001, R-002, R-005

Common setup · R-001, R-002, R-005 · config → build → start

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

## Member request cancellation · J3

R-001, R-004, R-005, R-006

Common setup · R-001, R-005, R-006 · config → build → start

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

Reviewed · R-001 · Reload returns the member to Catalogue; reopening My requests retrieves persisted statuses and restores Cancel only for pending entries.

Reviewed · R-002 · Reload returns Ada to Catalogue; reopening My requests retrieves persisted statuses and enables Cancel only for pending requests.

Reviewed · R-003 · Successful cancellation retains the request in member history while removing it from the pending queue and restoring catalogue availability.

Reviewed · R-004 · The existing /mine helper preserves distinct request IDs and mixed cancelled and pending statuses without filtering.

Reviewed · R-005 · The pending queue excludes cancelled requests; a new reservation receives a distinct ID, and approving it preserves the original member’s cancelled history.

Reviewed · R-006 · After authenticated reload, Ada returns to Catalogue and must reopen My requests to inspect approved history.

Reviewed · R-007 · R-007 inventory reports exactly three approved changes and no outside changes. Source comparisons confirm scoped cancellation responsibilities; schema and tests remain unchanged.

Reviewed · R-008 · Reload returns members to Catalogue; reopening My requests showed persisted cancellation without a Cancel control for both tested titles.

Reviewed · FINAL · Authenticated member reload returns to Catalogue; reopening My requests showed persisted cancellation without an action and enabled Cancel only for pending entries.
