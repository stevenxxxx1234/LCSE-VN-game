# PRE-04/V496-R2 — Authoritative scene EP settlement wiring

## Scope
Connects the versioned V496-R1 calculation snapshot to the existing erotic narrative request, committed StorySegment, ordinary world Tick, and hidden post-commit rollback checkpoint.

## Write path
1. The existing erotic-panel action contract is validated, then the requested female participants and owned dual methods are resolved against live Characters. Charm is computed through `systemCalculator.calculateCharm`; callers cannot submit charm values.
2. After the existing interaction-mode Character adjudication has completed, the calculation is recomputed from current Characters and attached as a server-authored `StorySegment.dualCultivationScene` snapshot before archive queueing and narrative commit.
3. `StorySegmentFromAI` explicitly omits the new metadata. AI JSON cannot supply a plan, CharacterId list, or EP values.
4. The existing hidden post-commit world-time checkpoint reads the committed segment snapshot, runs the ordinary `advanceTimeAndWorldCore` unchanged, then adds only the scene-specific remainder to each unique Character (protagonist plus female participants), after offsetting the ordinary passive cultivation EP already booked by that unchanged Tick.
5. Each Character update uses `updateCharacterByIdAuthoritatively`, expected entity version, a stable child command ID derived from segmentId+CharacterId, store-stat sanitization, and exact EP readback. V499 makes the offset explicit: the frozen scene target total is reduced by the per-character ordinary passive baseline captured in the archived scene plan, so ordinary passives are not counted twice. V1 cultivation rates are pinned across all twelve stages. The world.advance command has a stable segment-scoped idempotency key. Any mismatch throws within the hidden checkpoint and rolls the world tick and all scene EP writes back together; the accepted story segment remains committed under existing behavior.

## Preservation
- No changes to mode-specific target stores, relationship records/graph, interaction text validation, or non-dual shortcuts.
- Normal passive `0.01 EP/hour` world-tick growth is not modified; PRE-04 scene EP is additive after ordinary tick.
- Scene mode is still restricted to `erotic-panel-action`; Story mode and ordinary erotic shortcuts carry no scene metadata.
- AI-generated scene DTO cannot inject settlement metadata.

## Validation
`tests/v497-dual-cultivation-authoritative-settlement.test.mjs` guards the wiring boundary, stable idempotency keys, Character-authoritative mutation, hidden checkpoint, AI DTO exclusion, and post-Tick ordering. The V496/V499 rule tests cover tier rates, ownership/gender/mode constraints, and the passive-offset conservation equation. Baseline CI #926 succeeded on the parent implementation (129/129); the new V499 code requires its own full CI run.

## Remaining PRE-04
The dedicated dual-scene selection UI is implemented in V498. PRE-04 remains open pending V499 full CI plus real browser and internal-checkpoint failure/retry/replay verification.
