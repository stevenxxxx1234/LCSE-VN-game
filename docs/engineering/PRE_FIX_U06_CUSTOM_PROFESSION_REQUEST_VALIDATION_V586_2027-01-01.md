# PRE-FIX-U06a / V586 — Custom profession request contract and authoritative salary/skill reference validation

- Canonical owner: U06 / PRE-R10; no new hiring subsystem.
- Adds an application-scoped `FactionCustomProfessionRequestV1`: custom title/duties, career experience/background, exact active profession-definition ID/version, and an explicitly selected existing applicant skill.
- The request is player-application data only. It does not create a global profession definition, job opening, eligibility rule or employment contract at submission time.
- Validation requires an active, exact-version profession definition with a fixed salary range; the selected applicant skill must match a node in that definition's skill tree. The ordinary minimum skill-tier gate is not applied here; the seven-round interview remains the exceptional assessment gate.
- The existing salary quote engine uses ±20% around a base salary. To keep every possible quote inside the selected profession's fixed salary band without changing normal job salary behavior, the validator computes a safe base salary and rejects bands too narrow to contain that quote interval.
- Custom C selection is mutually exclusive with published job openings, may coexist with A/B, and remains player-only at the authoritative service boundary.
- V586 tests active/versioned reference, fixed salary bounds, safe base salary, narrow-range rejection, selected skill evidence, stale reference rejection, content/shape validation and C-layer exclusivity. V587 wires the player-only application form, application-scoped virtual opening, custom interview context, salary preview/acceptance and approval-only creation of the actual opening and employment contract. Full seven-round browser E2E and readback remain open; U06 remains open.
