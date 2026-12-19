# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Cancel pending book requests · J1

R-001, R-002, R-004, R-007

Common setup · R-001, R-002, R-004, R-007 · config → build → start

Test example · ada reloads → click My requests (tests/journey.mjs line 40)

Test example · current reloads → click My requests (tests/journey.mjs line 57)

## Cancel pending book requests · J2

R-001, R-002, R-004, R-005, R-007

Common setup · R-001, R-002, R-004, R-005, R-007 · config → build → start

Test example · ada reloads → click My requests (tests/journey.mjs line 40)

Test example · current reloads → click My requests (tests/journey.mjs line 57)

## Cancel pending book requests · J3

R-004, R-007

Common setup · R-004, R-007 · config → build → start

Test example · ada reloads → click My requests (tests/journey.mjs line 40)

Test example · current reloads → click My requests (tests/journey.mjs line 57)

Reviewed · R-001 · Reload returns Ada to the catalogue; reopening My requests retrieves persisted cancelled Atlas without a Cancel button.

Reviewed · R-002 · With both successful responses held, releasing Birch first left Atlas pending and disabled until its own response was released.

Reviewed · R-003 · The authenticated cancellation endpoint commits before returning success; a fresh SQLite connection and member history both retained cancelled Atlas while the catalogue showed it available.

Reviewed · R-004 · Reload returns Ada to Catalogue; reopening My requests showed cancelled ID 1 without an action and unrelated pending ID 2 with Cancel enabled in both title orders.

Reviewed · R-005 · Reload after approval opens Ada’s Catalogue; reopening My requests shows approved Atlas without any action.

Reviewed · R-006 · R-006 inventory comparison confirms exactly the three permitted files changed, with zero out-of-scope changes.

Reviewed · R-007 · R-004’s follow-up recorded Birch ID 2 as [2,"pending",true] while Atlas cancellation was held, and the reverse title order produced the same result.

Reviewed · FINAL · Reload returns Ada to Catalogue; reopening My requests showed the original cancelled ID without Cancel and the unrelated pending request still actionable in both title orders.
