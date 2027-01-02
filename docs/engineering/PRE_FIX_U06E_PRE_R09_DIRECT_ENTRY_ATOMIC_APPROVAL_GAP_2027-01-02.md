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

- **Confirmed missing requirement:** the current model supports one application record containing multiple selected dimensions, but it does not provide a direct-entry orchestrator that commits the required A/B/C identity/employment consequences as one atomic transaction.
- A successful C-layer hire currently does not itself atomically grant selected A/B layers. Separate dimension approvals can leave a partially approved application, by design.
- Do not “fix” this by letting the employer/reviewer impersonate a territorial issuer or membership authority. A-layer decisions must continue to be signed by the exact territorial issuer; B-layer decisions by the membership authority; C-layer decisions by the employer/controller.
- Existing independent A/B/C review remains valid and must be preserved. This is a missing additional direct-entry workflow, not a reason to replace or weaken the established path.

## Bounded implementation contract for U06E

- Add an explicit direct-entry composite approval operation for a qualified open C-layer position, with the applicant's explicit territorial/nationality choice, retain/end-existing-affiliation decisions, and membership choice captured in the application snapshot.
- Carry the correct reviewer identity for each selected authority (territorial issuer(s), membership controller, employer). Revalidate every authority, option, job opening, skill, salary quote, applicant state and world version at commit time.
- Execute all selected A/B/C consequences inside one parent `executeAuthoritativeMutation` / `TurnTransaction`; nested domain services must join the parent transaction. Any failed signer, stale option, failed readback, insufficient employer funding or hire rejection must roll back all layers, membership, contract, salary/vacancy effects and archive/event projections.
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

- U06D remains CLOSED for the standard independent-approval archetypes.
- U06E direct-entry atomic approval: **OPEN — source-level gap confirmed; implementation and acceptance not yet started**.
- PRE72-013 / PRE-R09 and overall PRE release remain OPEN. Do not mark PRE-R09 closed from U06D evidence alone.
