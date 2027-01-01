# PRE-FIX-U06a / V586 — Custom profession request contract and authoritative salary/skill reference validation

- Canonical owner: U06 / PRE-R10; no new hiring subsystem.
- Adds an application-scoped `FactionCustomProfessionRequestV1`: custom title/duties, career experience/background, exact active profession-definition ID/version, and an explicitly selected existing applicant skill.
- The request is player-application data only. It does not create a global profession definition, job opening, eligibility rule or employment contract at submission time.
- Validation requires an active, exact-version profession definition with a fixed salary range; the selected applicant skill must match a node in that definition's skill tree. The ordinary minimum skill-tier gate is not applied here; the seven-round interview remains the exceptional assessment gate.
- The existing salary quote engine uses ±20% around a base salary. To keep every possible quote inside the selected profession's fixed salary band without changing normal job salary behavior, the validator computes a safe base salary and rejects bands too narrow to contain that quote interval.
- Custom C selection is mutually exclusive with published job openings, may coexist with A/B, and remains player-only at the authoritative service boundary.
- V586 tests active/versioned reference, fixed salary bounds, safe base salary, narrow-range rejection, selected skill evidence, stale reference rejection, content/shape validation and C-layer exclusivity. V587 wires the player-only application form, application-scoped virtual opening, custom interview context, salary preview/acceptance and approval-only creation of the actual opening and employment contract. V588 adds a full browser path for player submission, seven-round interview pass, salary acceptance, approval-only opening creation and contract readback. CI execution is pending; U06 remains open until it passes.


## V588–V589 follow-up: custom profession browser flow and ordinary-job revalidation

- V588 adds `tests/browser/prestage-custom-profession-admission-e2e.mjs` and mounts the actual `FactionAdmissionPanel`. It verifies protagonist-only custom request submission, application-scoped snapshot creation, no public opening/contract/library mutation at submission, salary-range preview and explicit acceptance, and approval-only creation of one consumed opening plus the matching employment contract.
- The browser fixture seeds a completed/passed seven-round interview receipt to isolate the custom virtual-opening and salary acceptance integration. It does **not** claim to exercise seven live interview scenes; the existing V446–V466 interview pipeline and V540 browser evidence remain the owner of live round execution.
- V589 rejects a custom-profession request whenever the applicant has an eligible published C-layer job. The same condition is revalidated at initial submission, interview preparation, salary acceptance, and final C approval so a newly opened ordinary job cannot be bypassed after the custom application was filed. The UI disables the custom path when a currently eligible ordinary opening exists.
- Regression coverage: `tests/v586-custom-profession-request-validation.test.mjs` checks eligible/ineligible ordinary-job cases; the V588 browser script verifies the custom path when no ordinary opening is available. The full CI/browser run is pending.
- A full TypeScript check and production build passed at the earlier 7b5411b checkpoint before V589's later revalidation import; the current head is awaiting a fresh full run. Do not mark U06 closed until the current branch's typecheck, aggregate tests and browser E2E pass.

## V588 implementation corrections

- Salary quote preview and acceptance now count `application.selectedJobOptions`, not `selection.jobOpeningIds`, because a custom virtual opening is application-scoped and intentionally has no published opening ID in the user's ordinary C-selection array.
- Custom C-layer errors are isolated from unrelated A/B dimension errors. The C-only request is not blocked by an unrelated territorial or membership warning; its own C-layer configuration remains fail-closed.
- The player-only exception does not relax NPC eligibility, the shared character/relationship model, the global content policy, or Story/Erotic mode boundaries.
