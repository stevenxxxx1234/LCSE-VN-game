# PRE-09/V469 — Profession Library WorldStore and SaveBundle Integration

## Unit identity

- Unit: `PRE-09/V469`
- Parent: `4d8b688d97302149e8a22d9d3f31019b48bbc7527863f00b9c5a65222a8b0568`
- Branch: `feature/pre-01-02-technique-progression`
- Scope: connect the V468 append-only profession definition library to the existing world authority and complete save/import contract.

## Delivered

1. Adds `professionDefinitionLibrary` to the existing persisted `visualNovelWorldState_v2` world-store state. It is not a separate storage silo.
2. Adds authoritative world-store commands for create, bounded bulk create, optimistic version update, duplicate, and retirement. Each operation delegates semantics to the V468 pure library rules, runs through the existing `commitWorldCommand` → `executeAuthoritativeMutation` rollback/event boundary, checks the latest library revision inside the mutation, updates one world-state field and performs a persisted-state readback.
3. Adds matching `GameCommandType` values for every mutation. Parameters contain identity, version/source and expected library revision.
4. SaveBundle export/import now validates the optional profession library state with the complete V468 state validator. If present but malformed, import fails before applying replacement data. Older world saves that omit the field remain valid; no schema-version bump or fabricated profession records are introduced.
5. World reset restores the canonical empty library state through the existing `initialState` path.

## Preserved boundaries

- Static system templates remain in the V467 immutable catalog; world persistence stores only overrides/version history.
- This unit does not transform `types.Profession` employment contracts, make any template into an active world profession, open a job, award a qualification, alter ability ranks or create career/skill data on Characters.
- No relationship/mode, global content policy, female-only, dual-cultivation, faction membership, hiring or salary mechanic is changed.
- All write authority remains within existing WorldStore authoritative commands; no component or AI model receives direct store-write privileges.

## Verification

- Adds `test:v469-profession-library-world-store-and-save`.
- Tests exercise full save validation, replacement round-trip, empty library, legacy omission, malformed-state rejection, version/history corruption, checksum-recomputed tamper rejection, and static coverage that each WorldStore mutation routes through the authoritative command/readback boundary.
- Feature Actions additionally runs strict TypeScript, production build, V467/V468 domain validation and the inherited PRE-01/02, PRE-04/05/06/07/10/11/12 regression suite. Full browser and actual runtime acceptance remain later release gates.
