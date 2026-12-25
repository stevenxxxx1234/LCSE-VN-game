# PRE-V20.72.0 CI repair — V451 selection function scope after V454

CI run #778 (`51762164397`) completed TypeScript, production build, and PRE-01 through PRE-10 checks up to V451. It failed at the V451 static contract asserting that interviewer selection does not create Characters.

Root cause: the old test sliced `factionAdmissionInterviewService.ts` from the V451 selection function to end-of-file. V454 correctly appended the separate `materializeSelectedPlayerJobInterviewersForAdmission` function to the same service module. The broad slice therefore included V454's authorized Character creation and incorrectly attributed it to V451.

Repair: bound the V451 static inspection to the source range between `selectPlayerJobInterviewersForAdmission` and `materializeSelectedPlayerJobInterviewersForAdmission`, and assert both distinct function boundaries exist. V451's no-world-write guarantee is unchanged; V454 remains the only path that creates the selected interviewer Characters.

Status: `STALE_FUNCTION_SCOPE_ASSERTION_ALIGNED / FULL_CI_RERUN_REQUIRED`.