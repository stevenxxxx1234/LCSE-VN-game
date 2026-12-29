# PRE-11/V529-01 — 1-year / 10-year production WorldTick integration

## Unit boundary

This unit closes the long-span production WorldTick orchestration smoke-test gap after V500 (span policy/daily slices), V501 (sequential execution/replay keys) and V503 (outer TurnTransaction rollback). It does not replace or duplicate those units.

## Production paths exercised

- `handleStoryCruiseAction`
- `executeStoryCruiseTickPlan`
- `advanceTimeAndWorld`
- `advanceTimeAndWorldCore`

The V529-01 fixture uses deterministic adapters for AI narrative generation, the outer authoritative-mutation/transaction wrapper, the archive repository and external NPC action services. V529-02 separately replaces the NPC work-attendance stub with the production executeNpcWorkShiftDuringWorldTick service; see PRE_V20_72_PRE11_NPC_WORK_ATTENDANCE_LONGSPAN_V529_02.md.

## Verified 360-day run

- 360 daily WorldTick entries and 360 relationship synchronization calls.
- One committed narrative segment passed to the archive adapter.
- One cruise transaction lifecycle: begin once, commit once, no rollback, lock released.
- Protagonist wage plus passive-income total: 4,800; female NPC wage total: 600; employer remaining balance: 998,200.
- Protagonist cultivation EP increased from 100 to approximately 359.2.
- Character affinity and authoritative RelationEdge projection both read back as approximately 54.
- Annual/decade summaries: 0 / 0 under the existing 365-day profile-period policy.

## Verified 3,600-day run

- 3,600 daily WorldTick entries with unique per-slice command IDs.
- 120 monthly payroll periods reconciled: protagonist wages 12,000, female NPC wages 6,000, employer debits 18,000.
- Protagonist wage plus passive-income total: 48,000; female NPC wage total: 6,000; employer remaining balance: 982,000.
- Protagonist cultivation EP increased from 100 to approximately 2,692.
- Female NPC affinity and authoritative RelationEdge projection both reached the existing cap of 100.
- Annual/decade summaries: 9 / 0 under the existing 365-day profile-period policy.

## Calendar and summary boundary

Cruise preserves the existing 360-day game-year convention. Character profile summaries preserve `CHARACTER_PROFILE_POLICY_V1.annualPeriodHours = 365 * 24`; V332 separately verifies the existing decade-summary rule at 10 × 365 days. Consequently, a 3,600-day (10 game-calendar-year) cruise produces nine 365-day annual periods and no decade summary.

V529-01 does not silently change the calendar or profile-summary policy. Their reconciliation requires a separate design decision and regression scope.

## Explicit non-claims / remaining PRE-11 work

- V529-01 itself contains no due NPC work-shift, job-search/application, social, practice, insight or book-study tasks. V529-02 now proves production NPC work-shift attendance only; it does not prove job-search/application, social, practice, insight or book-study execution.
- AI profile consolidation calls are 0 in this fixture; it does not validate followed-NPC profile update behavior.
- The archive repository is an adapter, not real IndexedDB. Actual archive timestamp/participant persistence and browser save/reload are not proven here.
- The outer transaction wrapper is an adapter. Real mid-cruise rollback/recovery remains covered separately by V503 and is not replaced by this test.
- Cruise narrative remains batch-generated before the daily world slices; per-year narrative/world-state interleaving remains unproven.

## Validation

- Targeted V529-01 step: Run #1357, step 136 — PASS.
- Full workflow: Run #1357 — **172/172 successful steps, 0 failures, 0 skipped**.
- Exact test commit: `3a08ecbbcf36d5a463e7d85ee39132885bc26cf4df79c4f368eeaf73c7bed81e`.

**Status: CLOSED / CI_VERIFIED for V529-01 only. V529-02 is separately CLOSED / CI_VERIFIED. PRE-11 remains OPEN.**
