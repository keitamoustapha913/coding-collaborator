# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1, J2

R-001, R-002, R-004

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests retrieves persisted cancelled and approved entries without Cancel buttons.

Reviewed · R-002 · A held Atlas response leaves Birch actionable; after an Atlas failure, retry succeeds without reloading or disturbing Birch’s completed cancellation.

Reviewed · R-003 · A fresh authenticated history read retained cancelled Atlas and pending Birch, while the librarian queue retained Birch and excluded Atlas.

Reviewed · R-004 · A stale librarian approval returned 409 with visible feedback; Atlas remained available for a replacement request while Birch stayed pending.

Reviewed · R-005 · Reloading after approval returns Ada to Catalogue; opening My requests shows approved Atlas with zero Cancel buttons.

Reviewed · R-006 · Inventory and complete changed sources confirm permitted scope only.

Reviewed · R-007 · After member reload, Catalogue opens by default; reopening My requests reveals the persisted cancelled or approved status without a Cancel button.
