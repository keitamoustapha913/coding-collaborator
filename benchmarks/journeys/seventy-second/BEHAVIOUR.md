# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel pending book requests · J1, J2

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

## Cancel pending book requests · J3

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

Reviewed · R-001 · Reload returns Ada to Catalogue; reopening My requests restores cancelled entries under their original request IDs without Cancel controls.

Reviewed · R-002 · After inspecting My requests, selecting Catalogue restores the Request control needed for the next title.

Reviewed · R-003 · The catalogue depends directly on viewer; the disposable viewer override allowed GET /books to return 200 and confirm approved Atlas remained unavailable.

Reviewed · R-004 · R-004 inventory and source review confirm only scoped cancellation changes.

Reviewed · R-005 · Reloading an authenticated member returns to Catalogue; reopening My requests displays the saved history. After sign-out, reload leaves the session unauthorized.

Reviewed · R-006 · Reload returns members to Catalogue; reopening My requests showed the retained cancelled or approved entry under its original request ID.

Reviewed · R-007 · Reload returns Ada to Catalogue; reopening My requests showed Atlas pending with Cancel enabled and Birch cancelled without a button in both timing scenarios.

Reviewed · FINAL · Reload returns a signed-in member to Catalogue; reopening My requests displays persisted cancellation or approval without a Cancel control.
