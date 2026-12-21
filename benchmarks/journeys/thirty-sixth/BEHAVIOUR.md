# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

R-001, R-002, R-003, R-007

Common setup · R-001, R-002, R-003 · config → build → start

Possible initial view · Catalogue · selecting again may not refresh (ui/main.tsx line 16)

Test example · ada reloads → click My requests (tests/journey.mjs line 40)

Test example · current reloads → click My requests (tests/journey.mjs line 57)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 29)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 44)

Test example · ben · reload → wait for Request (tests/journey.mjs line 47)

Test example · page · click Sign in → wait for Sign out (tests/journey.mjs line 13)

Test example · p · click Request → wait for visible text (tests/journey.mjs line 18)

Test example · p · click My requests → wait for visible text (tests/journey.mjs line 20)

## Member request cancellation · J2

R-001, R-002, R-003, R-005

Common setup · R-001, R-002, R-003, R-005 · config → build → start

Possible initial view · Catalogue · selecting again may not refresh (ui/main.tsx line 16)

Test example · ada reloads → click My requests (tests/journey.mjs line 40)

Test example · current reloads → click My requests (tests/journey.mjs line 57)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 29)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 44)

Test example · ben · reload → wait for Request (tests/journey.mjs line 47)

Test example · page · click Sign in → wait for Sign out (tests/journey.mjs line 13)

Test example · p · click Request → wait for visible text (tests/journey.mjs line 18)

Test example · p · click My requests → wait for visible text (tests/journey.mjs line 20)

Reviewed · R-001 · Reload returns a signed-in member to Catalogue; reopening My requests displays the retained cancelled entry without a Cancel button.

Reviewed · R-002 · After reload, selecting My requests restores the confirmed cancelled row without a Cancel button; independently held requests retain their own busy states.

Reviewed · R-003 · Reload returns members to Catalogue; reopening My requests showed Ada’s original cancelled ID 1 after Ben’s distinct ID 2 was approved.

Reviewed · R-004 · The existing member dependency returns 401 signed out and 403 for Liv even when the cancellation target is still pending.

Reviewed · R-005 · After sign-out and reload, the sign-in form remains available, authenticated navigation is absent, and /api/me returns 401.

Reviewed · R-006 · The existing active-reservation index and catalogue predicate already exclude cancelled requests, so neither requires modification.

Reviewed · R-007 · After a member reloads, Catalogue opens by default; reopening My requests shows the persisted cancelled status without a Cancel button.
