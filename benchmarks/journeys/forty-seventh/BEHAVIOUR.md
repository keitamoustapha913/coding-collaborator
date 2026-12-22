# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel pending book requests · J1, J2

R-001, R-002, R-007

Common setup · R-001, R-002, R-007 · config → build → start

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

## Cancel pending book requests · J3

R-001, R-005

Common setup · R-001, R-005 · config → build → start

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests showed both cancelled entries persisted without Cancel controls.

Reviewed · R-002 · Reload returns members to Catalogue; reopening My requests revealed the original cancelled ID even after another member’s distinct request was approved.

Reviewed · R-003 · After Ada logged out, her identity endpoint returned 401 while Ben and Liv retained their separate authenticated sessions.

Reviewed · R-004 · R-004 passes. The source inventory and hash comparison identify exactly three modified files. Their edits remain within cancellation responsibilities; no schema, dependency, runner or unrelated changes are evident.

Reviewed · R-005 · Reloading an authenticated member session returns to Catalogue; reopening My requests reveals the persisted approval.

Reviewed · R-006 · Reload returns members to Catalogue; reopening My requests confirmed Ada’s cancellation remained intact after Ben’s approval of the same title.

Reviewed · R-007 · Independent request-ID response gates demonstrated that Birch can complete while Atlas remains visibly busy, and that a later Atlas failure does not undo Birch’s cancellation.

Reviewed · FINAL · Reload returns members to Catalogue; reopening My requests confirmed that a late Atlas failure preserved pending Atlas and cancelled Birch before retry.
