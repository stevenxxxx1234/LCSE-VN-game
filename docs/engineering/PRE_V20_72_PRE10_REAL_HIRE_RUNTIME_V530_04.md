# PRE-10/V530-04 — Real interview-accepted salary to employment contract integration

Date: 2026-12-30

## Scope

Extend the existing V433 A/B/C admission-dimension runtime test to call the real `professionalService.hireCharacterToFaction` implementation. No parallel hiring service or duplicate admission test is introduced.

## Run #1445 failure and source finding

Run #1445 (`52658351778`) reached V433 and failed inside the real hire service with `岗位合同参数与公开招聘条件或已接受薪酬报价不一致。` The salary acceptance receipt itself was present and correctly passed the admission service's source, final-round and opening binding checks.

The defect was in the hire service's final exact-text comparison. `assertWorldTextAllowed` normalizes input text using NFKC; the submitted position description therefore became normalized, while the authoritative opening retained its original full-width punctuation. Comparing the normalized submitted description against the raw stored description falsely reported that the public opening had changed. This was a false-negative contract binding, not an invalid accepted salary or a real opening mutation.

## Change

- `professionalService.hireCharacterToFaction` now validates and NFKC-normalizes the authoritative opening title and description through one shared helper in both the initial preflight and the authoritative `beforeExecute` revalidation. Both sides are compared in the same normalized representation; the latest readback cannot reintroduce the raw-text false rejection.
- Salary quote, opening ID, base salary, accepted salary, skill category/subcategory, position tier, organization role/grade, payroll capacity and vacancy checks remain unchanged.
- V433 now explicitly asserts that the fixture description changes under content-policy normalization, then runs the real hire path and verifies the resulting contract, vacancy decrement and independent membership/enrollment state.

## Acceptance

- Seven-round interview and finish-now decision produce a deterministic accepted salary receipt bound to the current C-layer application and live opening.
- C-layer approval calls the real professional hire service, writes one active Profession contract, and reads back the exact accepted salary and opening identity.
- Vacancy is decremented exactly once; existing B-layer membership and student enrollment remain unchanged; employer cash is not prematurely deducted.
- Full PRE workflow must pass before this unit is marked CI_VERIFIED.

Status: IMPLEMENTED / CI_PENDING. Run #1445 exposed the NFKC comparison defect; the corrective source/test change is committed separately and requires a fresh full workflow.