# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel pending book requests · J1, J2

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

## Cancel pending book requests · J3

R-001, R-002, R-004, R-005, R-007

Common setup · R-001, R-002, R-004, R-005 · config → build → start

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

Reviewed · R-001 · Reload returns a signed-in member to Catalogue; reopening My requests showed persisted cancellation and approval statuses.

Reviewed · R-002 · Reload returns members to Catalogue; reopening My requests showed Ada’s original cancelled ID and Ben’s distinct approved ID.

Reviewed · R-003 · The existing partial index releases cancelled books while approved books remain reserved; both competing-action orders produced exactly one winner.

Reviewed · R-004 · A committed cancellation can remain visibly pending and busy until response delivery while another request completes independently.

Reviewed · R-005 · Reloading Ada’s signed-in session returns to Catalogue; reopening My requests shows the persisted approved Atlas entry without Cancel.

Reviewed · R-006 · R-006 inventory and source review confirm the agreed three-file boundary. The changed contents implement only cancellation, its authenticated client and member controls.

Reviewed · R-007 · After reload, reopening My requests showed cancelled for both Atlas and Birch; Liv’s refreshed queue was empty and Ben could request each title.

Reviewed · FINAL · Reload returns a signed-in member to Catalogue; reopening My requests showed persisted cancellations without Cancel controls.
