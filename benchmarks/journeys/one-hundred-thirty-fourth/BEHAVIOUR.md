# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel a pending book request · J1, J2, J3

R-001, R-002, R-004, R-005, R-008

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

Reviewed · R-001 · Reload returns a signed-in member to Catalogue; reopening My requests displayed the persisted cancelled Atlas and approved Birch without cancellation controls.

Reviewed · R-002 · After reload, reopening My requests retrieves both saved cancellations without Cancel buttons, regardless of response delivery order.

Reviewed · R-003 · The mounted cancellation endpoint returns 409 after a competing approval commits, preserving both the approved request and its active reservation.

Reviewed · R-004 · Reload returns a signed-in member to Catalogue; reopening My requests retrieves the persisted history with the original request IDs.

Reviewed · R-005 · The queue displays Queue empty during its initial fetch as well as after an empty response; the completed response distinguishes those states.

Reviewed · R-006 · After a failed sign-in, retrying on the same form successfully restores member navigation; signing out and reloading leaves /api/me returning 401.

Reviewed · R-007 · The existing one_active index covers pending and approved requests only, so cancellation releases the reservation without a schema change.

Reviewed · R-008 · After a member reloads, My requests must be reopened to inspect persisted status; both cancellation journeys confirmed cancelled history there.

Reviewed · R-009 · A committed approval remains an active reservation even when the member attempts cancellation from previously read pending state.

Reviewed · FINAL · Reload returns a signed-in member to Catalogue; reopening My requests showed persisted cancellations without actions in both response completion orders.
