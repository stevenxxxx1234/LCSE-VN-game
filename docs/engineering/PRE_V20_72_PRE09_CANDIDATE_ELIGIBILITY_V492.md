# PRE-09/V492 — Bound Job Profile Candidate Eligibility Runtime

## Unit identity
- Unit: `PRE-09/V492`
- Parent: `6063d383e30c7c480b8c7a35ea5c1aa692a6e104dae5469e4b7ab868e8b595e0`
- Branch: `feature/pre-01-02-technique-progression`
- Requirement trace: `VN Simulator V20.72.0—V20.80.0 阶段详细内容扩展.docx`, PRE-09 profession, qualification and hiring requirements; existing V484–V491b Job Profile and vacancy activation contracts.

## Gap closed
V489–V491b allowed a saved vacancy to pin and activate an exact Job Profile version, but NPC job discovery/application and the final C-layer hire authority did not evaluate the bound profile against the applicant. The binding was integrity metadata rather than an enforced candidate gate.

## Delivered
- Adds a pure, read-only candidate evaluator for a vacancy's exact active Job Profile.
- Legacy openings with both profile reference fields absent return `NOT_REQUIRED`; the prior eligibility path is preserved.
- Exact active profile binding is required. Partial/malformed references and inactive versions block; missing snapshots/catalogs remain `UNKNOWN`.
- Applies Profession Definition female-only and gender eligibility at the candidate boundary.
- Resolves entry/profile skill-node requirements to the pinned Profession Definition skill tree, including prerequisite-node closure, and validates matching Character skills with the existing profession skill validator.
- Checks explicitly configured minimum cultivation tier against the actual Character cultivation tier.
- Does not infer career grade from Ability rank or employment contract. Grades above entry grade, aptitude, qualifications, prerequisite career history, course completion, book study/ownership, tool possession and facility access currently return `UNKNOWN` because authoritative runtime evidence is not materialized.
- Integrates the gate into NPC search, NPC application pre-write, and both initial and authoritative pre-write C-layer hire checks.
- Existing position tier, quota, payroll, salary quote, membership separation, employment contract write and readback remain unchanged.

## Protected behavior
- No unbound vacancy or old save is migrated to a profile.
- No changes to the established NPC position-tier rule, C-layer membership/employment separation, dual-mode dispatcher, relationship data, dual cultivation, female-only item rules, or global content policy.
- No qualification, course completion, study receipt, item ownership, facility access, skill, career grade, salary or employment fact is fabricated.
- AI remains outside candidate authority.

## Verification
Adds `test:v492-profession-job-profile-candidate-eligibility` to the blocking feature workflow. Tests cover legacy pass-through, exact version, partial/missing references, skill-node threshold, female-only policy, and `UNKNOWN` for career/qualification/course evidence. Full workflow also runs strict TypeScript, production build, R1 baseline verification and existing technique/NPC/dual-mode/save regressions.


## V492 test-harness correction
The first full feature run passed TypeScript/build and all preceding PRE gates, then exposed a test-fixture mistake: the local `run(character = actor, ...)` helper applies JavaScript's default parameter when called with `undefined`, so the purported missing-candidate check actually retested the eligible Character. The assertion now passes `null` explicitly to exercise the evaluator's missing-snapshot branch, and it separately asserts the vacancy-binding helper's `JOB_PROFILE_LIBRARY_NOT_AVAILABLE` UNKNOWN result. No runtime behavior was weakened.
