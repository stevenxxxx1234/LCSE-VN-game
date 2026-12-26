# PRE-04/V496-R2 — Authoritative scene EP settlement wiring

## Scope
Connects the versioned V496-R1 calculation snapshot to the existing erotic narrative request, committed StorySegment, ordinary world Tick, and hidden post-commit rollback checkpoint.

## Write path
1. The existing erotic-panel action contract is validated, then the requested female participants and owned dual methods are resolved against live Characters. Charm is computed through `systemCalculator.calculateCharm`; callers cannot submit charm values.
2. After the existing interaction-mode Character adjudication has completed, the calculation is recomputed from current Characters and attached as a server-authored `StorySegment.dualCultivationScene` snapshot before archive queueing and narrative commit.
3. `StorySegmentFromAI` explicitly omits the new metadata. AI JSON cannot supply a plan, CharacterId list, or EP values.
4. The existing hidden post-commit world-time checkpoint reads the committed segment snapshot, runs the ordinary `advanceTimeAndWorldCore` unchanged, then adds the separately calculated scene EP to each unique Character (protagonist plus female participants).
5. Each Character update uses `updateCharacterByIdAuthoritatively`, expected entity version, a stable child command ID derived from segmentId+CharacterId, store-stat sanitization, and exact EP readback. The world.advance command has a stable segment-scoped idempotency key. Any mismatch throws within the hidden checkpoint and rolls the world tick and all scene EP writes back together; the accepted story segment remains committed under existing behavior.

## Preservation
- No changes to mode-specific target stores, relationship records/graph, interaction text validation, or non-dual shortcuts.
- Normal passive `0.01 EP/hour` world-tick growth is not modified; PRE-04 scene EP is additive after ordinary tick.
- Scene mode is still restricted to `erotic-panel-action`; Story mode and ordinary erotic shortcuts carry no scene metadata.
- AI-generated scene DTO cannot inject settlement metadata.

## Validation
`tests/v497-dual-cultivation-authoritative-settlement.test.mjs` guards the wiring boundary, stable idempotency keys, Character-authoritative mutation, hidden checkpoint, AI DTO exclusion, and post-Tick ordering. The V496 pure rule tests cover arithmetic and ownership/gender/mode constraints. The full regression initially exposed an obsolete V339 source-format assertion that pinned the old one-line `beforeExecute` callback. V339 now accepts whitespace/multiline formatting while still asserting that the parent `world.advance` callback executes `advanceTimeAndWorldCore`; no runtime assertion was weakened. CI re-run pending.

## Remaining PRE-04
The dedicated dual-scene selection UI and end-to-end browser interaction test remain V496-R3. Until that closes and the combined CI passes, PRE-04 is not marked complete.
