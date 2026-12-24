# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel pending book requests · J1, J2, J3

R-001, R-002, R-005, R-006, R-007

Common setup · R-001, R-002, R-005, R-007 · config → build → start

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

Reviewed · R-001 · Liv’s queue refresh after request creation exposed the new Approve controls; Ada’s reload returned to Catalogue before reopening My requests.

Reviewed · R-002 · Reload returns members to Catalogue; reopening My requests retrieves the persisted history.

Reviewed · R-003 · The existing active-request index and catalogue predicate count only pending and approved requests; committed cancellations retain history while restoring availability.

Reviewed · R-004 · Inventory and source review confirm only the three permitted files changed. All 16 remaining files, including schema, dependencies, runner and child journey, are unchanged. R-003 and R-001 changes remain within their assigned responsibilities; R-006 reports all three journeys passing.

Reviewed · R-005 · After Ada reloads, Catalogue opens; My requests displays approved Atlas without Cancel.

Reviewed · R-006 · Reload returns members to Catalogue; reopening My requests reveals persisted cancellation or approval without a Cancel control.

Reviewed · R-007 · Reload returns Ada to Catalogue; reopening My requests displays the persisted per-book statuses and eligible Cancel controls.

Reviewed · FINAL · Reload returns members to Catalogue; reopening My requests reveals persisted statuses and eligible Cancel controls.
