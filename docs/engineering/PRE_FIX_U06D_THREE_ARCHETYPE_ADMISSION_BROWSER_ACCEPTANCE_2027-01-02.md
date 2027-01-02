# PRE-FIX-U06D — Three-Archetype Admission UI-to-Approval Browser Acceptance

- Unit: PRE-FIX-U06D
- Owner: PRE-FIX-U06 / PRE72-026
- Scope: PRE-R08, PRE-R09, PRE-R10 and PRE-R13 integration evidence
- Date: 2027-01-02
- Status: IMPLEMENTED AS TEST FIXTURE + BROWSER E2E; VALIDATION PENDING
- Canonical owners reused: `FactionAdmissionPanel`, `factionAdmissionRules`, `factionAdmissionService`, `territorialAffiliationService`, `factionAcademyService`, `professionalService`, `FactionAdmissionInterviewPanel`, existing salary acceptance and authoritative hire services.
- No production gameplay, eligibility, relationship, dual-mode, content-policy or hiring code changed in this unit.

## Gap closed by this unit

V432 already proves the three organization archetypes at the domain-plan and application-submission boundary, and V588 proves the protagonist-only custom-profession/salary/hire route. However, the issue ledger still lacked browser evidence that the real A/B/C application UI and authorized approval/readback work across all three archetypes. This unit adds that missing UI-to-authoritative-service integration test without rebuilding the existing PRE-06/PRE-07 membership graph or PRE-10 interview engine.

## Test fixture

`tests/browser/mount-faction-admission-archetypes.tsx` creates one real protagonist, separate authorized faction reviewers, and three distinct employer archetypes:
1. Territorial government: explicitly configured resident-identity issuer, B-layer commercial membership and C-layer operational opening.
2. Member organization: B-layer association membership and C-layer opening, with no territorial issuer.
3. Employment-only bar/venue: C-layer opening only, with no invented A-layer territorial identity or B-layer formal membership.

All three share one existing protagonist skill record and use the actual `FactionAdmissionPanel`, `FactionAdmissionInterviewPanel`, authoritative approval service, salary acceptance service and hire service.

## Browser acceptance assertions

`tests/browser/prestage-faction-admission-archetypes-e2e.mjs`:
- Submits the real UI form and verifies exact selected dimensions A/B/C, B/C and C respectively.
- Verifies submission alone does not grant identity, membership, consume a vacancy or create an employment contract.
- Runs A and B approvals independently under the configured authorized reviewer and verifies authoritative readback.
- Seeds a completed seven-round interview result fixture for each selected C opening, then accepts salary through the actual interview UI.
- Verifies salary acceptance alone still does not hire or consume the vacancy.
- Runs authorized C approval through the existing service and verifies exactly one active contract, consumed vacancy and final application state for each archetype.
- Verifies the venue remains without a fictitious territorial affiliation or formal membership.

The seven-round interview result is a controlled fixture for the already-covered PRE-10 interview-result state contract; it does not replace the existing interview UI/strategy/scene tests and does not claim to simulate a live AI provider.

## CI wiring

The test is wired into:
- fast Linux remediation preflight;
- full Linux PRE remediation acceptance;
- Windows Server 2022 Chromium compatibility acceptance.

The source/test commits and resulting CI run IDs are recorded in the live issue register after fresh runs complete.

## Closure rule

Do not mark PRE72-026 closed until the new browser test passes on Linux and Windows and the full aggregate, dual-mode/archive and release packaging gates also pass. A test fixture or passing unit test alone is not release acceptance.
