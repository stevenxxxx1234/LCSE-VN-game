# PRE-11/V529-06 — Production NPC neutral social encounters over 1-year / 10-year Cruise

## Unit boundary

- Unit: `PRE-11/V529-06`.
- Extends the existing V529-01 long-span Cruise/WorldTick integration and the production NPC work, owned-book study, insight and practice coverage in V529-02—V529-05.
- Does not duplicate V339 scheduler-boundary assertions or generic relationship-store tests. This unit proves the production same-city NPC social candidate selection and social encounter service are executed through real daily Cruise/WorldTick orchestration.
- It does not introduce dialogue generation, affinity growth, relationship labels, romance or mode-specific interaction outcomes.

## Production path

Production `handleStoryCruiseAction` → daily `advanceTimeAndWorld` / `advanceTimeAndWorldCore` → NPC intent reconciliation → same-city `resolveNpcSocialEncounterCandidate` → production `executeNpcSocialEncounterDuringWorldTick` → existing `markCharactersAsMet` relationship authority → production social event/timeline/memory writes and final readback.

The action handler, social candidate rules and ability service are production code. Store/ECS, relationship command and outer authoritative-mutation/TurnTransaction/archive boundaries are deterministic test adapters. The adapter for `markCharactersAsMet` mirrors its neutral zero-affinity/SSOT write contract; it does not generate relationship gains.

## Fixture contract

- Two male NPCs share one uniquely resolved authoritative Country/City location. One has an explicit active `socialize` goal; the other is a living co-located target.
- Neither participant is the protagonist, is on an active work shift or has an active combat session.
- The service must record one neutral encounter per game-calendar day with bilateral timeline and NPC-memory evidence and a canonical RelationEdge `met=true` fact.
- The encounter must not increase either directed affinity, add relationship tags/labels, create romance, or generate dialogue.

## Acceptance assertions

- The 360-day and 3,600-day runs each execute exactly one production social encounter per daily WorldTick.
- Every actor/target/day identity is unique; each result is `social_encounter_recorded`.
- Each daily encounter creates exactly two timeline receipts and two relationship memories, one for each participant.
- The RelationEdge is marked met with empty tags and zero affinity in both directions; Character affinity projections remain zero and relationship-label projections remain empty.
- Existing V529-01—05 cruise, work, book, insight, practice, salary, passive-income, relationship, archive-adapter and transaction assertions remain active.

## Validation status

- Test: `tests/pre11-real-worldtick-cruise.integration.test.mjs`, existing `test:pre11-real-worldtick-cruise`; no duplicate runner.
- CI: PENDING. Closure requires the V529 long-span integration step and complete workflow on the exact commit.
- Real-browser/IndexedDB archive restore, autonomous job search/application and followed-NPC AI profile consolidation remain outside this unit.

**Status: IMPLEMENTED / CI_PENDING for PRE-11/V529-06 only. PRE-11 remains OPEN.**
