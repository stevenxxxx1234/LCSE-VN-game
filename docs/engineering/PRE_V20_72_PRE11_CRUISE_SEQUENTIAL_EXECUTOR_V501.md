# PRE-11/V501-R1 — Sequential cruise slice executor, replay keys and fail-stop

## Scope
V501 extracts the already-required daily slice loop into a deterministic sequential executor. It does not create a second world Tick or alter any NPC simulation cadence.

## Execution contract
- Accepts the immutable daily plan from V500 and one stable cruise request ID.
- Validates contiguous slice indexes, positive safe-integer hours no greater than 24, bounded slice count, request-ID syntax and the single final world-event emission rule.
- Awaits each slice executor before starting the next slice.
- Derives each child command ID as `world.advance:cruise:<requestId>:<sliceIndex>`.
- Returns only after every slice succeeds. A rejection propagates immediately; no later slice is attempted.
- Production action handling passes each slice to the existing `advanceTimeAndWorld` authority and keeps the executor inside the original outer cruise `TurnTransaction`.

## Tests
`tests/v501-story-cruise-executor.test.mjs` verifies 49-hour sequential execution, exact slice ordering, final-only narrative world-event emission, stable command IDs across replay of the same request ID, invalid plan rejection, and stop-after-failure behavior. It also asserts the production call stays between the existing cruise transaction start and commit/rollback paths.

## Acceptance boundary
This is a deterministic executor and fail-stop unit test, not a claim that a browser-driven 1/10/20-year cruise has been end-to-end exercised. Real outer transaction rollback after a mid-span failure, save/restore, command journal dedupe under actual retry, WorldTick domain invariants and archive time ordering still require integration fixtures.
