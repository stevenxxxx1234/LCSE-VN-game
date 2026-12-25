# PRE-V20.72.0 CI repair — V446 age field allow-list

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent HEAD: `815f6e4e76c53b3ae589613993e68271f67edf6edad2a14a0a57fbfcaaa16c90`
CI run: #757 `51709500684`, failed in `test:v446-player-job-interviewer-generation`.

## Root cause

V447 added the deterministic adult-age property to both interviewer candidate interfaces, populated it during validated mapping and added an underage negative test. The validator's strict unknown-field allow-list was not updated at the same time. Correct provider candidate objects containing `age` were therefore rejected with `PLAYER_JOB_INTERVIEW_CANDIDATE_UNKNOWN_FIELD` before the adult-age check.

## Repair

Add `age` to the candidate field allow-list. The existing strict integer range check (18–150), field limit, content validation, exact three-candidate count, uniqueness and no-authority contract remain unchanged.

Only `domain/playerJobInterviewRules.ts` changes. No AI prompt, Character lifecycle, application logic, game mechanics or content policy changes.

## Verification

The V758 workflow at HEAD `815f6e4e76c53b3ae589613993e68271f67edf6edad2a14a0a57fbfcaaa16c90` must rerun after this source change. V446 must pass, followed by V447/V448 and all existing protected regressions.

## Status

`AGE_FIELD_ALLOWLIST_ALIGNED / CI_PENDING`; no PRE-10 or pre-stage acceptance is implied.
