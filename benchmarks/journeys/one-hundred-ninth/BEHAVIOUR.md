# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1, J2, J3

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

Reviewed · R-001 · Reload returns a signed-in member to Catalogue; reopening My requests displays persisted cancellation and approval statuses.

Reviewed · R-002 · After an interrupted Atlas cancellation, Birch remained visibly pending with an enabled Cancel and no alert before Atlas was retried.

Reviewed · R-003 · Cancellation releases Atlas without deleting its history; a subsequent reservation received a distinct ID, and stale approval could not overwrite cancellation.

Reviewed · R-004 · Independent temporary databases produced Ada ID 1 and Ben ID 2 for both titles; the two-pending-request variants produced Ben ID 3 without altering Ada’s cancelled record.

Reviewed · R-006 · Inventory comparison identifies exactly the three approved files, with no outside changes. Supplied contents confirm changes remain within route, client and member-history responsibilities.

Reviewed · R-007 · After reload, the member journey reopens My requests to verify persisted status; both Atlas and Birch reported cancelled.

Reviewed · R-008 · A fresh Atlas reservation received ID 4 after cancellation of ID 1; stale approval returned 409 and Atlas remained available.
