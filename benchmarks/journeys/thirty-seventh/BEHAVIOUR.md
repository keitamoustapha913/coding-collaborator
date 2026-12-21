# Shared application behaviour

Original discovery and project test examples guide verification. Each check needs current evidence.

## Member request cancellation · J1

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

## Member request cancellation · J2

R-001, R-002, R-003, R-005, R-006

Common setup · R-001, R-002, R-003, R-005, R-006 · config → build → start

Possible initial view · Catalogue · selecting again may not refresh (ui/main.tsx line 16)

Test example · ada reloads → click My requests (tests/journey.mjs line 40)

Test example · current reloads → click My requests (tests/journey.mjs line 57)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 29)

Test example · liv · reload → wait for visible text (tests/journey.mjs line 44)

Test example · ben · reload → wait for Request (tests/journey.mjs line 47)

Test example · page · click Sign in → wait for Sign out (tests/journey.mjs line 13)

Test example · p · click Request → wait for visible text (tests/journey.mjs line 18)

Test example · p · click My requests → wait for visible text (tests/journey.mjs line 20)

Reviewed · R-001 · Reloading returns the signed-in member to Catalogue; reopening My requests retrieves persisted history, including cancelled and approved rows without Cancel controls.

Reviewed · R-002 · Reload returns Ada to Catalogue; reopening My requests restores the original cancelled request ID without actions, even after another member receives approval for the same book.

Reviewed · R-003 · Ada’s cancelled Atlas request retained its original ID after renewed sign-in, while Ben’s approved reservation used a distinct ID and kept Atlas unavailable.

Reviewed · R-004 · The existing member dependency returns 401 Please sign in for signed-out callers and 403 Members only for librarians before cancellation eligibility is evaluated.

Reviewed · R-005 · Reload returns Ada to Catalogue; reopening My requests restores the same newest-first request identities and statuses.

Reviewed · R-006 · Reloading Ada's authenticated page returns to Catalogue; opening My requests displayed approved Atlas without Cancel.

Reviewed · R-007 · R-007 scope and exclusion audit passed.

Reviewed · R-008 · After reload, members return to Catalogue; reopening My requests confirms the persisted cancellation and absence of the Cancel control.

Reviewed · FINAL · A stale cancellation returns 409 and displays an Atlas-local failure alert; reopening My requests retrieves the approved entry without Cancel or residual alerts.
