# PRE-FIX-U06D — Three-Archetype Admission UI-to-Approval Browser Acceptance

- Unit: PRE-FIX-U06D
- Owner: PRE-FIX-U06 / PRE72-026
- Scope: PRE-R08, PRE-R09, PRE-R10 and PRE-R13 integration evidence
- Date: 2027-01-02
- Status: U06D SUBUNIT CLOSED — LINUX AND WINDOWS CHROMIUM ACCEPTANCE PASS; PARENT PRE72-026 AND OVERALL PRE RELEASE REMAIN OPEN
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

## Additional defect found during browser execution

The first real three-archetype browser run exposed a UI readback defect at the final C-layer approval: the authoritative service completed the last selected dimension and changed the application to `approved`, but `FactionAdmissionReviewPanel` immediately filtered all terminal applications out. That removed the success status node before the UI could expose the final decision to the reviewer. This was a presentation/readback defect, not a failure of the hire transaction.

- The reviewer panel now retains the latest ten completed approved/rejected applications as read-only history alongside active applications.
- Terminal application status is explicit (`全部所选维度已批准` / `申请已拒绝`); terminal records expose no further approval/rejection buttons.
- The browser gate now asserts that final C approval feedback remains visible and the completed dimension is read-only.
- No A/B/C eligibility, authority, salary, hiring, dual-mode, or content-policy rules were relaxed.

## Diagnostic evidence from the pre-fix browser run

- Linux fast preflight run `53270339569` reached the C-layer approval and timed out only while waiting for the reviewer status element.
- The diagnostic snapshot at timeout was: application `approved`; dimension statuses `A=approved, B=approved, C=approved`; worldVersion `56`; `activeTurnTransaction=false`; `inFlightCommandIds=[]`.
- The reviewer panel text at the same point was the empty-state message “当前没有待审批或部分完成的三维准入申请。” and the C-layer button was absent.
- This confirms the authoritative A/B/C approval and hire workflow had completed; the failure was the reviewer panel filtering out the terminal application before the UI could display final success/readback. The bounded read-only history fix directly addresses this observed cause.

## Shared-protagonist fixture correction

The first post-UI-fix browser run confirmed the government A/B/C flow, including all three approvals, one active contract and one active membership. It then stopped at the member-organization submission because the fixture deliberately reuses one protagonist across all three archetypes: the protagonist correctly retained the resident affiliation granted by the first government approval. The old assertion incorrectly expected the global protagonist affiliation list to be empty for the next non-territorial organization.

- The test now snapshots the applicant's territorial affiliations immediately before each submission.
- Non-territorial archetypes must preserve that exact prior affiliation set, proving they do not invent or mutate territorial identity; they are no longer incorrectly required to erase valid identity granted by a different organization.
- This is a test-fixture assertion correction only. No production territorial or admission logic changed.

## Association membership qualification fixture correction

The next Linux browser run passed the territorial-government A/B/C case and correctly preserved the applicant's prior territorial affiliation for the member-organization case. It then received an authoritative B-layer rejection because the shared test protagonist had cultivation tier 1 while the default tier-5 association's admission policy requires cultivation tier 5 (organization rank 7, default minimum rank minus two). The service correctly rejected the unqualified applicant; the fixture, not the policy, was incomplete.

- The shared applicant fixture now starts at cultivation tier 5, satisfying the existing association admission threshold while retaining the tier-4 operations skill used by C-layer hiring.
- Reviewer fixtures remain at their prior default tier; no admission threshold, membership policy, or production service was weakened.
- The browser test continues to exercise the actual `association-member` path and real `applyToFaction` qualification logic.

## Canonical cultivation EP fixture alignment

The first rerun after setting the applicant's displayed cultivation tier to 5 still received the same association rejection. Source inspection of `sanitizeAndCalculateStats` showed why: cultivation EP is authoritative; because the fixture retained its old EP value of 2, canonicalization correctly recomputed the tier from that EP and ignored the inconsistent tier label.

- The fixture now derives `cultivationEP` using the canonical `getEPForTier(cultivationTier, 1)` rule, so tier and EP are internally consistent before canonical character materialization.
- This preserves the existing progression model and association admission threshold; the test no longer injects an inconsistent character snapshot.

## CI wiring

The test is wired into:
- fast Linux remediation preflight;
- full Linux PRE remediation acceptance;
- Windows Server 2022 Chromium compatibility acceptance.

The source/test commits and resulting CI run IDs are recorded in the live issue register after fresh runs complete.

## Fresh Linux validation result

- Fast Linux remediation preflight `53271725206`, exact tested code SHA `29feb51ff4688df1bd5f9786515f1f9bbff09f9bc94746a0aaf3eb58701662e2`: SUCCESS.
- TypeScript check and production build passed; focused V241/V432/V586/V587 plus V578 passed.
- SaveBundle export/import passed with 3,600 archived scenes / 225 chunks, tampered archive rejection, backup restoration and archive cursor readback.
- Real browser story progression passed: setup → world.initialize → opening scene → player choice → second scene → world tick → archive commit.
- Three-archetype real UI flow passed:
  - Territorial government: A/B/C approved; 1 active employment contract; 1 active membership.
  - Member organization: B/C approved; 1 active employment contract; 1 active membership.
  - Employment-only venue: C approved; 1 active employment contract; 0 active memberships; no fictitious territorial identity.
- Browser runtime reported no page errors. Windows and full Linux aggregate acceptance remain pending; this is not yet PRE release closure.

## Fresh Windows validation result

- Windows Server 2022 compatibility run `53271725205`, exact tested code SHA `29feb51ff4688df1bd5f9786515f1f9bbff09f9bc94746a0aaf3eb58701662e2`: SUCCESS.
- Windows TypeScript check and production build passed; Chromium production startup smoke, IndexedDB interrupted-turn recovery, opening-world technique bootstrap, ordinary story progression, and 3,600-scene SaveBundle export/import/tamper-rejection/backup recovery all passed.
- The three-archetype browser gate also passed on Windows:
  - Territorial government A/B/C: one active contract and one active membership.
  - Member organization B/C: one active contract and one active membership.
  - Employment-only venue C: one active contract and zero memberships.
- Windows compatibility summary artifact: `18454949172`; archive digest `93cf8ed39ea32022f7e573cd531ade01f1d5da955939fdb90d50baa67d3d7eeb`.
- U06D's stated cross-platform browser acceptance is now closed. This does not close parent PRE72-026 or overall PRE acceptance, which still require the full aggregate regression, protected dual-mode/save gates, release build/package and traceability checks.

## Closure rule

Do not mark PRE72-026 closed until the new browser test passes on Linux and Windows and the full aggregate, dual-mode/archive and release packaging gates also pass. A test fixture or passing unit test alone is not release acceptance.

## Integrated Linux preflight confirmation

- The expanded fast Linux run `53275146139`, SHA `aacd6a1d493ed4912bddb719a08114f3cfb5c7588439714893d14fa1ab9348a4`, passed the complete focused candidate matrix, 3,600-scene SaveBundle export/import and tamper-rejection, ordinary opening/story/second-scene/world-tick/archive progression, and this three-archetype UI flow in one job.
- Final browser readback:
  - `faction:u06d:government`: selected/approved A+B+C; activeContracts=1; activeMemberships=1.
  - `faction:u06d:member-org`: selected/approved B+C; activeContracts=1; activeMemberships=1.
  - `faction:u06d:bar-venue`: selected/approved C; activeContracts=1; activeMemberships=0.
- The E2E run reports no browser page errors and no remaining active approval transaction. U06D remains closed; overall PRE release remains open.


## Integrated Windows preflight confirmation

- Windows Server 2022 compatibility run `53275052181`, SHA `047cafeaf0382b912248a3208746903b1ca6c1dbce61b0c67a4ac5145ca21d10`: SUCCESS.
- Windows run passed the full PRE-G15 fixture matrix (including V247 and V203/V394/V507/V510/V555/V474/V516/V563/V564/V584/V585), TypeScript and production build, technique bootstrap, startup smoke, interrupted-turn/IndexedDB recovery, ordinary story progression, 3,600-scene SaveBundle roundtrip/tamper rejection, and the complete three-archetype U06D browser flow.
- Final browser readback matches Linux: government A/B/C → 1 contract + 1 membership; member organization B/C → 1 contract + 1 membership; employment-only venue C → 1 contract + 0 memberships.
- Successful Windows compatibility summary artifact: ID `18456661276`; SHA-256 `1f7d7461ff12802978cca0fac2ccfa34661686ee3a61efcb27f6d9d37d3bc963`.
- U06D is closed on both platforms. Parent PRE72-026 and overall PRE delivery remain open for custom-profession-specific and full aggregate acceptance.

