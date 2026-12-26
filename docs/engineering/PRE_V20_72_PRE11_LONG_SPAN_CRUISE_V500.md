# PRE-11/V500-R1 — Long-span story cruise with bounded daily WorldTick slices

## Confirmed source gap
The original V20.72—V20.80 design requires cruise to let the player select years or decades, generate a long-span story summary, and advance the world and NPCs. The previous UI hard-coded `hoursToAdvance: 4` even though the same panel already provided hour/day/month/year inputs. The previous cruise handler then called one long `advanceTimeAndWorld` once; this bypassed intermediate daily NPC action budgets and was capped by the ordinary single-Tick ten-year limit.

## V500-R1 implementation

### Player-selected time span
- Cruise now reads the existing `getHoursFromInput()` result.
- It preserves the current calendar convention of 360 days per game year.
- The versioned V1 cruise policy permits positive integer spans from 1 hour through 20 game years (7,200 game days).
- Cruise is disabled while the existing `驻足` (halt) control is active; invalid/over-limit spans are rejected both in UI and the action request contract.

### Daily Tick orchestration
- `planStoryCruiseTickSlices` deterministically divides the selected interval into slices of at most 24 hours, validates the sum, and assigns stable indexes.
- `handleStoryCruiseAction` executes every slice by calling the existing `advanceTimeAndWorld` authority with `world.advance:cruise:<requestId>:<sliceIndex>` as its idempotency key.
- All slices stay inside the existing outer cruise `TurnTransaction`; a failed slice throws through the same transaction failure path rather than committing an incomplete span.
- Every slice reuses the existing world-clock advance, aging/lifecycle, passive income, payroll cursors, NPC schedule LOD, work shifts, social, practice, insight, book-study, world task budget, monthly/annual profile update, journal and readback logic.
- Narrative world-event generation is suppressed for intermediate slices and explicitly emitted once at the final slice (including a final sub-day remainder). When an ordinary non-cruise caller does not supply this option, the previous `daysToAdvance > 0` rule remains unchanged.
- The ordinary single-Tick limit of ten years is unchanged. Long cruise is supported by bounded daily orchestration, not by widening the normal Tick.

### Deliberately preserved boundaries
- Cruise remains a story-mode action. It does not switch to erotic mode or alter the shared Character/relationship authority.
- Existing narrative validation, global content policy, dual-mode constraints, archive append, affinity/relationship projection, and current cruise interruption control are untouched.
- LOD intervals (1/6/24/168 hours), per-Tick task budgets, scheduler checkpoint bounds and domain formulas are unchanged. This avoids turning an LOD safety cap into an unbounded catch-up loop.
- This implementation does not claim every remote NPC runs at protagonist precision: the existing LOD cadence and budget remain authoritative.

## Tests and validation
`tests/v500-story-cruise-simulation.test.mjs` checks 1/23/24/25/48/49-hour boundaries, 15-year and 20-year conservation, slice maximums, a single final narrative-event emission, invalid durations, use of selected UI time, stable per-slice IDs, cruise contract bounds, and unchanged ordinary world-event default behavior.
The full CI run #932 for the V500 code HEAD was still pending when this report was prepared. A successful latest-HEAD CI is required before this unit is marked verified.

## V501-R1 sequential execution hardening

V501 adds `executeStoryCruiseTickPlan`, which executes the planned daily slices strictly in order, generates the same stable requestId+sliceIndex command IDs on replay, and stops immediately if any authoritative Tick rejects. The executor is invoked inside the existing outer cruise TurnTransaction. Unit tests cover ordering, key stability, malformed plans, and failure stop; they do not replace the required end-to-end transaction rollback/recovery fixture.

## Remaining V500-R2 / PRE-11 integration evidence
1. Run a realistic 1-year and 10-year world fixture through the actual WorldTick coordinator, not only the slice planner.
2. Verify wages, employer debits, passive income, work shifts, NPC social, practice/insight/book-study task budgets, lifecycle, affinities, annual/decade profile summaries, and world events against the exact simulated time interval.
3. Verify append-only scene archive timestamps and participant references remain consistent with the cruise span; the current narrative generator still creates the cruise's multi-segment story before the daily world slices run, so per-year narrative/world-state interleaving is not claimed.
4. Inject a failure mid-cruise and verify the outer TurnTransaction restores world time, Characters, relationships, world tasks, event journal and archive cursor; then verify retry/replay cannot double-settle a daily slice.
5. Verify browser interaction and save/reload while a long cruise is running or after interruption.

PRE-11 remains **partially implemented** until the above runtime and recovery evidence is complete.
