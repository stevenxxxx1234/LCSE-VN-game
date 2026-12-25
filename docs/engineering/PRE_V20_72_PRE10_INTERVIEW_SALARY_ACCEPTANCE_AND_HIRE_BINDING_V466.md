# PRE-10/V466 — Applicant-Accepted Salary and C-Layer Hire Binding

## Unit identity

- Unit: `PRE-10/V466`
- Parent commit: `e34588f30518788ace86e4698b97dcf58bd49c413959a4391e30cfcadf1f17fa`
- Branch: `feature/pre-01-02-technique-progression`
- Goal: close the gap between V464/V465's pure salary quotation and the mature C-layer hiring service.

## Delivered behavior

1. The pure salary policy now creates a deterministic acceptance receipt only from a completed, passed interview with exactly one `finish-now` decision bound to the final round's result fingerprint.
2. Each selected public job opening is bound to its own quote. Multi-job quotes are sorted by job ID and retain the public base salary, V464 negotiation range, final-round score, and exact result fingerprint.
3. Applicant acceptance is persisted through the new `faction.admission.interview.salary.accept` GameCommand with source/revision revalidation and authoritative readback. It does not hire, grant membership, transfer items, debit cash or settle payroll.
4. The prepared interview source fingerprint is shared through the existing admission-domain module. The C-layer service validates it without runtime-importing the complete interview service, preserving older isolated PRE-07 test builds.
5. C-layer approval for applications with a player interview requires a valid accepted receipt, reconstructs it against the current application, finished-round evidence and live public openings, and passes the negotiated salary to the existing `hireCharacterToFaction` authority.
5. The mature hire service permits a salary different from the public opening only when the supplied job-bound quote recomputes exactly against the current public base salary. Existing skill eligibility, active opening/quota, employer payroll sufficiency, transaction, contract write, quota decrement and readback remain intact.
6. Applications without a player-interview record retain their existing C-layer/public salary path. The two interaction modes continue to share the same Character and relationship model.

## Explicit boundaries

- Accepting a quote is not organization approval or an employment contract.
- C-layer hiring still requires the organization's current authorization and all existing profession, skill, quota and budget rules.
- Item and cash strategies remain non-executed intents in this unit.
- No story/erotic dispatcher, relationship authority, global content policy, female-only rule, dual-cultivation rule, territory identity or membership mechanic was redesigned.
- This unit is not PRE-10 or PRE-01–12 stage acceptance. Browser E2E, migration, clean install, archive/replay acceptance and other PRE gaps remain separate gates.

## Verification added

- V466 pure-contract tests cover deterministic receipt construction, final-round/decision/result linkage, multi-job binding, duplicate/missing/extra openings and invalid states.
- The feature workflow explicitly compiles the salary policy and runs the new V466 test in addition to the existing V464/V465 checks.
- The complete feature workflow still runs strict TypeScript, production build, baseline verification and the existing technique/NPC/mode/persistence regression set.
