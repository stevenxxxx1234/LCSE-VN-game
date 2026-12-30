# PRE-11/V530-03 — Game-calendar annual and decade summary alignment

Date: 2026-12-30

## Scope

Align new character activity timelines, Cruise duration, GameScreen time conversion, monthly NPC refresh cadence and annual/decade profile summaries to one canonical 360-day in-game calendar. Preserve the 365-day cadence of already-persisted timelines that predate the new explicit cadence field.

## Source changes

- Add GAME_CALENDAR_RULESET_V1 to domain/gameClockRules.ts as the single authority for 24-hour days, 30-day months and 360-day game years.
- Make StoryCruiseRules, GameScreen month/year conversion and the monthly NPC refresh read that authority rather than repeating 24/30/360 literals.
- Add optional annualPeriodHours to CharacterActivityTimeline. New timelines persist 360 × 24 hours. Existing schema-v1 timelines without the field are normalized to the historical 365 × 24 hours and retain their existing summary cursor; malformed explicit periods fail closed instead of resetting history.
- Make annual/decade summary generation, per-tick summary-budget accounting and AI profile-due checks use the persisted per-timeline cadence. This prevents a new 360-day timeline from being evaluated with the legacy global 365-day threshold.

## Compatibility and preserved behavior

- Existing saves with a timeline but no annualPeriodHours remain on 365-day summary windows; their prior summaries and lastAnnualSummaryAtHours are not rewritten or shortened.
- New timelines use the established 360-day GameScreen/Cruise year. Age-in-days, lifespan, salary accrual, monthly payroll, passive income, LOD, ordinary world-tick limits, and the Cruise 24-hour slicing rules are unchanged.
- No character identity, relationship authority, mode behavior, content policy, NPC goal priority, or ability progression rule changes.

## Acceptance

- V332 verifies new 360-day timelines and legacy 365-day timeline migration separately.
- PRE-11 production Cruise integration verifies exactly one annual summary after 360 days and ten annual plus one decade summary after 3,600 days.
- Existing full PRE workflow must complete before CI_VERIFIED status is assigned.

Status: IMPLEMENTED / CI_PENDING. This unit extends existing V332 and PRE-11 integration tests; it creates no duplicate timeline or Cruise runner.