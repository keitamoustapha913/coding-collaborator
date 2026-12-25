# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel pending book requests · J1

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

## Cancel pending book requests · J2

R-001, R-002, R-004, R-005

Common setup · R-001, R-002, R-004, R-005 · config → build → start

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

Reviewed · R-001 · After reload, member navigation returns to Catalogue; reopening My requests showed cancelled Atlas and approved Birch without Cancel controls.

Reviewed · R-002 · Reload returns members to Catalogue; reopening My requests retrieves persisted history. Cancelled Atlas ID 1 remained separate from Ben’s approved ID 3.

Reviewed · R-003 · A released Atlas reservation received a new ID, and cancelling the old ID returned 409 both before and after approval of the replacement.

Reviewed · R-004 · The cancellation alert can appear before reconciliation restores Cancel; S6 confirmed recovery while another request remained disabled.

Reviewed · R-005 · Reloading Ada’s signed-in session opens Catalogue; reopening My requests showed approved Atlas with zero Cancel buttons.

Reviewed · R-006 · The existing partial unique index covers only pending and approved requests, so cancellation requires no schema change.

Reviewed · R-007 · For both Atlas and Birch, reloading Ada’s session and reopening My requests showed cancelled with no Cancel control; Liv’s refreshed queue was empty.

Reviewed · FINAL · Liv’s refreshed rendered queue retained only Birch/Ada after Atlas cancellation and again after approval of Ben’s distinct Atlas request.
