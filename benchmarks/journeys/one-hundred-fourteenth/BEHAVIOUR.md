# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel a pending book request · J1

R-001, R-002, R-003, R-005, R-006, R-008

Common setup · R-001, R-002, R-003, R-005, R-006 · config → build → start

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

## Cancel a pending book request · J2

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests retrieves stored statuses and preserves distinct same-title request IDs.

Reviewed · R-002 · Reload returns members to Catalogue; reopening My requests retrieves persisted history, including cancelled records under their original IDs.

Reviewed · R-003 · Reload returns members to Catalogue; reopening My requests retrieves persisted history. A delayed reconciliation response did not overwrite a newer successful cancellation in S11.

Reviewed · R-004 · The existing session-backed member dependency identifies the owner, and cancelled requests remain in member history while leaving the pending queue and releasing catalogue availability.

Reviewed · R-005 · Reloading a member session opens Catalogue; reopening My requests retrieves approval changes made in Liv’s separate context.

Reviewed · R-006 · Reloading a signed-in member opens Catalogue; My requests must be reopened to inspect approved history.

Reviewed · R-007 · The existing active-only reservation index excludes cancelled requests, so cancellation requires no schema change.

Reviewed · R-008 · Reloading a signed-in member opens Catalogue; reopening My requests reveals the persisted cancelled or approved history.

Reviewed · FINAL · Reloading a member session opens Catalogue; reopening My requests retrieves the original request IDs and persisted statuses.
