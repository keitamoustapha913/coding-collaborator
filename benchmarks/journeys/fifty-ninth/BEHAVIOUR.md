# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel a pending book request · J1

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

## Cancel a pending book request · J2

R-001, R-002, R-004, R-005, R-007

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

## Cancel a pending book request · J3

R-002, R-004, R-007

Common setup · R-002, R-004 · config → build → start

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

Reviewed · R-001 · Reload returns members to Catalogue; reopening My requests displays persisted statuses. Empty-history checks waited for the application’s history response to finish.

Reviewed · R-002 · Reload returns members to Catalogue; reopening My requests confirmed Ada’s cancelled Atlas ID 1 persisted after Liv approved Ben’s distinct ID 3.

Reviewed · R-003 · Cancelled Atlas request 1 remained in Ada's history while a distinct Atlas request 5 could be created and approved.

Reviewed · R-004 · Reload returns a signed-in member to Catalogue; reopening My requests reveals the persisted cancellation statuses.

Reviewed · R-005 · Reloading Ada’s signed-in desktop page opens Catalogue; selecting My requests then displays the persisted approved Atlas entry without Cancel.

Reviewed · R-006 · The existing partial unique index and catalogue query both treat only pending and approved requests as active, so cancellation requires no schema or availability mutation.
