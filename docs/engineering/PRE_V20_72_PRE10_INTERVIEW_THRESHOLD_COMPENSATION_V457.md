# PRE-V20.72.0 / PRE-10 — V457 relationship/profession threshold compensation

## Starting checkpoint

Parent: `84ba874e9dfe6b1a378b45dbe574c34f046f10246b9b553c8d7addc62a3b38de` (V456 pre-scene assessment; GitHub Actions #787 passed all 80 workflow steps). V457 is a focused correction to the V456 threshold-preview formula, not a rewrite of the assessment pipeline.

## Source requirement

The V20.72.0–V20.80.0 expansion, PRE-10 pp. 44–46, specifies:
- One interviewer: interviewer→applicant relationship 50 or profession match 70 independently qualifies.
- Two interviewers: both selected interviewer relationships reaching 50 qualifies; profession match 70 independently qualifies.
- Three interviewers: select the two highest interviewer→applicant relationship values and apply the same two-interviewer rule.
- If neither direct gate is reached, average the relevant interviewer relationship values and combine that result with the profession-match percentage. The example explicitly allows a relationship in the 30s with profession match in the 50s to pass under the combined rule.

## Root cause

V456 normalized relationship with `clamp(avgAffinity / 50 × 100, 0, 100)` and required a composite score of 85. With both direct gates missed, affinity is below 50 and profession match below 70; the normalized relation was at most just under 100 and the profession score at most 69, so the arithmetic mean could never reach 85. The “combined compensation” branch was mathematically dead code.

## Corrected V1 formula

- Keep the direct relationship gate: every considered interviewer has interviewer→applicant affinity ≥50.
- Keep the direct profession gate: profession match ≥70.
- For compensation only, map the native signed affinity domain `[-100,100]` linearly to the same `[0,100]` range as profession match:
  `RelationshipScore = round(clamp((AverageAffinity + 100) / 2, 0, 100))`.
- `CompositeScore = round((RelationshipScore + ProfessionMatchScore) / 2)`.
- Compensation threshold: 60/100. This allows the source's documented example class to succeed while keeping low combined evidence below threshold. For example, affinity 35 and profession match 55 produce relationship score 68 and composite 62; affinity 30 and profession match 50 produce composite 58 and do not pass.
- One/two/three interviewer selection and stable CharacterId tie-breaking are unchanged. For three selected interviewers, only the top two interviewer→applicant affinity values are included.

The compensation threshold is now explicitly versioned by the rule identifier `pre10-interview-threshold-preview-v1` and is still a **preview**, never the final post-scene interview result. Final pass/fail remains deferred until V458+ scene round and readback processing.

## Tests

Adds an executable regression suite that compiles and invokes the exact production threshold function. It covers single, two, and three interviewer cases, independent direct gates, mixed 30s/50s compensation, a below-threshold example, top-two selection, stable tie-breaks and invalid inputs. V456's static contract assertion now tracks the corrected formula.

## Status

`IMPLEMENTED / BLOCKING_CI_PENDING / PRE10_PARTIAL`; the next PRE-10 unit should introduce round state and existing-mode scene dispatch, retaining the post-scene asynchronous result workflow, seven-round maximum, early completion choice and final salary/contract processing for subsequent units.


CI #788 compile repair: the V456 threshold preview result interface now declares the corrected V457 composite threshold literal (60) instead of the superseded V456 literal (85). Runtime formula is unchanged.
