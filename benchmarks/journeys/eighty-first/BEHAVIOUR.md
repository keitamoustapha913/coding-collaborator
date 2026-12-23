# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1, J2, J3

R-001, R-003, R-004, R-005, R-008

Common setup · R-001, R-003, R-004, R-005 · config → build → start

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

Reviewed · R-001 · Reload returns a signed-in member to Catalogue; reopening My requests retrieves persisted request statuses.

Reviewed · R-002 · The existing member session determines cancellation ownership; supplying another member’s identity in the request body still returned 409 and preserved that member’s reservation.

Reviewed · R-003 · Reload returns members to Catalogue; reopening My requests showed the persisted per-request statuses.

Reviewed · R-004 · Reload returns Ada to Catalogue; reopening My requests restores the stored descending history, including cancelled entries.

Reviewed · R-005 · After a member reload, Catalogue opens first; selecting My requests restores the persisted request history.

Reviewed · R-006 · Ben’s authenticated duplicate Atlas requests returned 409 “Book already reserved” both before and after approval, preserving Ada’s original request ID.

Reviewed · R-008 · After a member reload, reopening My requests showed the persisted cancelled status for both Atlas and Birch.

Reviewed · R-009 · Cancelled requests remain in member history but leave active reservations; a later request for the same book receives a distinct ID.
