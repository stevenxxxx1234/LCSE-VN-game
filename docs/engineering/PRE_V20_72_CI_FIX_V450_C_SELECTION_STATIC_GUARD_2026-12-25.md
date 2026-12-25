# PRE-V20.72.0 CI repair — V450 C-selection adapter static guard

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent HEAD: `83e24e11c0ec1c3493f7b86c633e237e520445d8e8012930689946e297af813d`
CI run: #772 `51716664793`.

## Failure

Full TypeScript validation and production build passed. The regression sequence passed through V448. V450 then failed only on a static source assertion that expected `const cSelection: FactionAdmissionSelection = {`.

## Root cause

V451's source-isolation implementation was tightened further by the later V451 correction: the C-only input is an inferred local literal accepted by the new dedicated `validateFactionAdmissionCSelection` API, rather than the previous adapter typed as the combined `FactionAdmissionSelection`. The assertion still described the superseded adapter even though the runtime/domain contract was updated.

## Repair

Update only the V450 test's static source assertion to match the current `const cSelection = {` adapter. The V452 dimension-local error model and V451 C-only validator remain intact. No production behavior or domain policy is changed.

## Verification

The full workflow is rerun at the new HEAD. V450, V451 and all existing gates must pass before marking the combined V451/V452 changes CI-verified.

## Status

`STALE_STATIC_GUARD_ALIGNED / BLOCKING_CI_PENDING`.