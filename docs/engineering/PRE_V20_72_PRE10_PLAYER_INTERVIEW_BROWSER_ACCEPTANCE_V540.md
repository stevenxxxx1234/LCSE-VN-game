# PRE-10/V540 — Browser acceptance of final-round salary quotes

## Scope

V540 closes the PRE-10 applicant-facing browser boundary after the existing V446–V466 interviewer, 1–7 round, strategy, threshold and salary-policy units. It reuses the existing B01 Chromium/IndexedDB browser harness and the production `FactionAdmissionInterviewPanel` plus `acceptPlayerInterviewSalaryQuoteForAdmission` service. It does not create a second interview model or a new hiring path.

## Acceptance scenario

- Mount a real applicant Character, interviewer Character, faction job opening and pending C-layer admission application in the browser store/ECS fixture.
- Seed a completed, passed second-round interview with a deterministic result/decision receipt and source fingerprint bound to the exact application, selected job, opening salary and applicant identity.
- Exercise the real visible `确认接受全部薪酬报价` button in Chromium; the panel calls the production salary-acceptance service.
- Verify the immutable salary receipt contains the expected job-bound annual quote and applicant identity.
- Verify acceptance leaves the C dimension pending, does not add faction membership, does not decrement vacancy, does not create a Character profession/employment contract, does not transfer applicant/faction currency, and does not advance game time. The UI explicitly tells the applicant that final hiring still requires authorized C-layer approval.

## Protected boundaries

- Interview outcome and AI hypothesis text are not themselves hire authorization.
- Applicant salary acceptance is a separate durable receipt, not an employment contract or membership grant.
- Formal hire remains owned by the existing C-layer authorized approval + `professionalService.hireCharacterToFaction` flow (V530-04); no duplicate hire implementation is added.

## Verification

- The existing `.github/workflows/prestage-browser-acceptance.yml` runs the V540 contract guard and the real Chromium browser harness.
- This unit covers the applicant UI acceptance path; the V446–V466 tests continue to cover interviewer selection, 1–7 round decisions, salary binding and policy edge cases, while V530-04 covers the authoritative hire integration.

**Status:** CLOSED / REAL_CHROMIUM_CI_VERIFIED. Browser workflow Run #63 (`52823356114`) on HEAD `e0a1eefc8af1e7f3acd85877a9a36f65a2abe8c3e090e03f7a6c4b4eeb8ccc8d` passed all 12 job steps, including the V540 contract guard and real Chromium startup/recovery harness. The browser log confirms the real `确认接受全部薪酬报价` click persisted the source-bound quote and preserved pending C-layer status, no membership/contract/vacancy/currency/time side effects. Earlier Run #28 (`52772329180`) also passed the same V540 browser acceptance. This closes V540's applicant salary-acceptance UI slice only; V530-04 remains the separate real authorized hire integration. It does not itself claim full PRE-10 or full PRE-stage acceptance.