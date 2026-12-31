# PRE-10 code audit correction — V570

- Inspected the existing V446–V466 PRE-10 implementation and V540 browser acceptance rather than treating the interview system as absent.
- Confirmed ordinary C-layer interviews already support AI interviewer candidate drafts, 1–3 interviewer selection/materialization, locked item/cash/eligible-affection strategy, pre-scene assessment, Story/Erotic dispatch, asynchronous result updates, 1–7 rounds, threshold compensation, job-bound salary quotes and applicant salary acceptance.
- Confirmed V540 proves salary acceptance does not auto-hire; final C-layer authorization is still required.
- Corrected the extraction threshold from the earlier erroneous 59 to the actual versioned composite threshold 60 in playerJobInterviewAssessmentRules.ts (V457 tests).
- The remaining PRE-R10 gap is narrower: no separate protagonist-only custom-profession exceptional application when no ordinary opening fits or normal entry requirements are unmet. Existing interview and salary services are bound to selectedJobOptions and actual faction.jobOpenings.
- Updated PRE72-026 to track only this missing extension. Future work must reuse the existing interview pipeline, not duplicate it.