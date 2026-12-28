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

## V529-01 — 1-year / 10-year production WorldTick integration

The dedicated integration fixture now exercises the production `handleStoryCruiseAction`, `executeStoryCruiseTickPlan`, `advanceTimeAndWorld` and `advanceTimeAndWorldCore` paths for 360 and 3,600 daily slices. It passed as step 136 in Run #1357 (full workflow 172/172, 0 failures, 0 skipped).

Observed deterministic results:
- 360-day run: 360 `world.advance` entries, 360 relationship synchronization calls, one archive-adapter enqueue, one outer cruise lifecycle, wages/passive income reconciled, employer debit reconciled, cultivation EP increased, and the authoritative RelationEdge matched the Character affinity projection.
- 3,600-day run: 3,600 `world.advance` entries with unique daily command IDs; wages/passive income and employer debits reconciled over 120 monthly payroll periods; cultivation EP increased; RelationEdge readback matched the Character projection. The female NPC affinity reached its existing cap of 100.
- The fixture deliberately uses deterministic adapters for AI narrative generation, the outer transaction wrapper, archive repository and external NPC action services. This validates production orchestration and daily WorldTick core, not real AI generation, actual IndexedDB archive persistence, or the NPC work/social/practice/insight/book-study service effects. V503 separately validates the real TurnTransaction rollback path.

### Remaining PRE-11 evidence (not closed)
1. Long-span execution of actual NPC work shifts, job search/application/review, social encounters, practice, insight and book-study task executors with real domain services and durable readback; the V529-01 fixture has no due NPC tasks and intentionally does not claim this.
2. Reconcile the existing 360-day cruise calendar with `CHARACTER_PROFILE_POLICY_V1.annualPeriodHours = 365 * 24`: the 360-day run produced 0 annual summaries; the 3,600-day run produced 9 annual summaries and 0 decade summaries. V332 separately verifies the existing 10 × 365-day decade-summary rule. No calendar/profile-policy change is made in V529-01; changing this requires an explicit design decision.
3. Verify append-only archive timestamps, participant references and per-year narrative/world-state interleaving. Cruise narrative is still generated as a batch before daily world slices.
4. Verify browser interaction, SaveBundle/IndexedDB persistence, interruption and recovery after a long cruise. V503 transaction rollback tests do not replace browser/restore acceptance.

PRE-11 remains **OPEN / partially implemented**. V529-01 closes only the long-span production WorldTick orchestration and economic/relationship smoke-test unit.
