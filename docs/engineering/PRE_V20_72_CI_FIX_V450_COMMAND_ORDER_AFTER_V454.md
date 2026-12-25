# PRE-V20.72.0 CI repair — V450 command registration order assertion

CI run #777 (`51761812859`) reached PRE-10 after TypeScript, production build and earlier PRE-01–PRE-09 gates passed. It stopped only at the V450 static GameCommand registry assertion.

Root cause: V454 correctly registered `faction.admission.interview.materialize` between the existing PRE-10 prepare/select commands and `faction.cohort.member.materialize`; the older V450 test still expected the pre-V454 contiguous sequence.

Repair: update only the V450 expected registry substring to include the new command. No runtime behavior or authorization rules change.

Status: `STALE_STATIC_ASSERTION_ALIGNED / FULL_CI_RERUN_REQUIRED`.