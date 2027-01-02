# PRE-FIX-U06E — PRE-R09 direct-entry atomic A/B/C approval gap audit

- Date: 2027-01-02
- Parent owner: PRE-FIX-U06 (faction admission / membership / employment)
- Requirement: PRE-R09, source pp. 34–36; the territorial-sovereign-faction direct-entry clause.
- Scope: source-level gap confirmation and bounded implementation contract. This report makes no production-code change and does not reopen the already closed U06D three-archetype browser subunit.

## Current source evidence

1. `domain/factionAdmissionRules.ts:762` — `validateFactionAdmissionSelection` derives a list of selected dimensions from independently selected territorial options (A), membership request (B), and job/custom-profession request (C). A/B/C can therefore be submitted together as one application record.
2. `services/factionAdmissionService.ts:565` — `approveFactionAdmissionDimension` is the only approval entry point. Each call creates its own `executeAuthoritativeMutation` with a distinct request/command ID and approves exactly one dimension.
3. In that single-dimension service, A invokes the exact territorial issuer's `grantTerritorialAffiliation` / `endTerritorialAffiliation`; B invokes `applyToFaction`; C invokes `hireCharacterToFaction`. Those domain effects are executed only when their respective dimension is approved.
4. `components/FactionAdmissionPanel.tsx:383–415` displays independent A/B/C status and the C-layer interview panel; its visible submission note explicitly says A/B/C approvals are still handled by their respective authorized subjects.
5. `PRE-FIX-U06D` has real Chromium evidence for three archetypes and independent authorized A/B/C approvals, salary acceptance, hire/vacancy and readback. It does not exercise the PRE-R09 direct-entry case as one atomic multi-authority transaction.

## Finding

- **Previously confirmed gap; implementation now committed:** the current model had one application record but separate per-dimension transactions. U06E adds a parent transaction orchestrator and UI action that nests each selected A/B/C approval under one transaction.
- A successful C-layer hire currently does not itself atomically grant selected A/B layers. Separate dimension approvals can leave a partially approved application, by design.
- Do not “fix” this by letting the employer/reviewer impersonate a territorial issuer or membership authority. A-layer decisions must continue to be signed by the exact territorial issuer; B-layer decisions by the membership authority; C-layer decisions by the employer/controller.
- Existing independent A/B/C review remains valid and must be preserved. This is a missing additional direct-entry workflow, not a reason to replace or weaken the established path.

## Implemented U06E path

- Added `approveFactionAdmissionDirectEntry`: it requires C plus at least one selected A/B dimension, verifies all selected dimensions are pending, accepts a reviewer identity per dimension, and invokes the existing dimension approval services as nested commands inside one parent `executeAuthoritativeMutation` / `TurnTransaction`. The current UI passes the current reviewer for each selected dimension; every nested service still verifies the exact authority.
- The composite input carries a reviewer ID per selected dimension. Every nested A/B/C service revalidates the exact issuer/controller, option, job opening, skill, salary quote, applicant state and current world version at its own command boundary.
- The browser E2E now deliberately makes the government C opening stale after A/B are selected, invokes the composite action, and asserts the failed C layer rolls back A/B records, application dimension statuses, employment and vacancy; it then restores the opening and verifies the successful atomic A/B/C path. The member-organization B/C path is also approved atomically; the employment-only venue retains its independent C-only approval.
- Do not bypass the existing A/B/C authority model, NPC ordinary gates, C-layer qualification/interview/salary/funding requirements, territorial multiple-affiliation rules, or the distinction between membership and employment.
- Preserve the current separate-dimension approval workflow for applications that are not using direct entry.

## Required closure tests

1. Territorial government: eligible C position plus explicit A territorial identity choice and B membership choice; all authorized signers approve; exactly one atomic transaction commits A+B+C and exact readback succeeds.
2. Existing territorial affiliation: test retain and end choices, including the military-discharge authority guard.
3. Non-territorial membership organization: direct C appointment can atomically establish B+C but never creates an A/nationality record.
4. Employment-only venue: C only; no fabricated B membership or A affiliation.
5. Negative/rollback: unauthorized A or B reviewer, stale job, invalid skill, salary outside accepted band, funding shortfall, duplicate request, or any nested service/readback failure leaves no partial A/B/C effects.
6. NPC control: the protagonist-only exceptional path remains unavailable to NPCs; NPCs continue to use ordinary eligibility gates.
7. Real browser UI path, SaveBundle roundtrip, and transaction journal/readback prove the complete direct-entry operation.

## Status

- U06D remains CLOSED for the standard three-archetype independent-approval coverage.
- U06E direct-entry atomic approval: **IMPLEMENTED; Linux/Windows CI and rollback browser acceptance PENDING**.
- The UI composite action is only available for a fresh pending application with C plus A/B selected. Existing independent dimension approvals remain unchanged. The current composite UI uses the current reviewer for each selected layer; the service accepts per-dimension reviewer IDs and still rejects any reviewer who lacks exact authority.
- PRE72-013 / PRE-R09 and overall PRE release remain OPEN until the new browser rollback/success E2E and aggregate CI pass.


## Follow-up hardening before CI

- Kept the composite decision message visible in the completed review history after the application transitions from `pending` to `approved`; only the action button disappears. This allows the real browser test and reviewers to observe the final atomic decision.
- Expanded failed-C rollback readback to assert the legacy member-ID projection, course Enrollment projection, organization balance/application-fee ledger and employment vacancy remain unchanged, in addition to A/B/C status, affiliation, membership and contract.


## Static contract guard alignment

- The existing V432 source guard correctly asserted that both single-dimension approval and rejection use `targetId: null`. U06E adds a third non-Character aggregate command for atomic direct entry. V432 now expects three and explicitly asserts that the composite operation nests the existing per-dimension approval service with stable child command IDs.
- No production code changed in this follow-up; the test contract was updated to reflect the additive command.


- V432's source-count guard was also updated from three to four occurrences of `resolveAdmissionApplicationApplicantCharacterId` (one helper declaration plus single-dimension approval, direct-entry approval and rejection preflights). The guard now covers the additive direct-entry entry point without weakening the existing checks.
