# PRE-01/02 technique progression V2 — implementation checkpoint

Date: 2026-12-23
Branch: `feature/pre-01-02-technique-progression`
Parent: R1-derived `candidate/pre-v20.72.0-r1`; immutable source remains `source/r1-v20.73.72.4`.

> This is an implementation checkpoint, not a phase acceptance report. Do not merge it to `main`, publish it as a complete game, or label PRE-01/02 accepted until all gates below are closed.

## 1. Contract being implemented

- Keep `AbilityRecord.tier` as the backwards-compatible persisted running/mastered tier.
- Add optional `progressionModelVersion: 2`, `potentialTier`, `masteryRealm`, and `creditedUseCount`; these are additive and absent on legacy rows.
- Read-only legacy projection preserves the stored tier and effects. Effective V2 effects are calculated against the current character capability; no normal read silently rewrites an old save.
- Legacy-to-V2 migration is explicit (book upgrade or training write) and preserves the original stored tier and proficiency. If it exceeds current capability, it remains stored but contributes only at the capability-capped runtime rank; training is blocked until capability catches up.
- Main/secret techniques are capped by cultivation rank; spirit techniques are capped by the lesser of cultivation and spirit rank.
- Existing V1 learning eligibility remains authoritative: book-tier cultivation/enlightenment eligibility is not waived by the V2 runtime rank-one representation. Explicit per-book minimums continue to be supported.
- Combat and passive consumers must use effective runtime projections, never potential rank. Invalid V2 records fail closed.
- V1 NPC practice contracts remain readable; V2 contracts bind potential/mastery/use-credit pre-state and expected post-state and require readback.
- Dual-cultivation bonuses are scene-only. They must not leak into ordinary passive cultivation or combat.

## 2. Current code surface

- `domain/techniqueProgressionRules.ts`: versioned deterministic progression, capability ceiling, runtime projection, explicit legacy migration.
- `domain/abilityCatalog.ts`: additive V2 record fields, normalizer, minimum-enlightenment parsing, book-to-ability creation, potential-tier upgrade comparison.
- `domain/abilityRules.ts`: character capability context, V2/legacy training preparation, book eligibility gates.
- `domain/npcPracticeRules.ts` and `services/abilityService.ts`: V2 NPC WorldTick practice contract, mutation, and Readback; V1 remains supported.
- `domain/npcInsightRules.ts`: new insight techniques start at runtime rank one with the requested tier recorded as potential; Readback checks potential.
- `domain/techniqueRules.ts`: passive/equipped/selected runtime effect projection; dual-scene-only bonus resolver and dual-profile validation.
- `services/combatService.ts`: active V2 technique is resolved at the attacker's current capability before the combat round.
- `services/factionAcademyService.ts` and `domain/factionAcademyRules.ts`: faction course/technique grants use capability-aware V2 record creation and validate optional enlightenment requirements.
- `components/CharacterScreen.tsx`: V2 technique detail shows potential, effective runtime rank, and mastery realm without mutating the save.
- `domain/numericCalculationRules.ts`: ordinary passive cultivation no longer adds dual-scene-only growth bonus.

## 3. Versioned progress coefficients — provisional, not balance-approved

The current V2 ruleset uses a deterministic candidate:
- one base proficiency point per practice hour;
- +10% per enlightenment rank above the first;
- +20% per potential/runtime rank gap;
- one point per newly credited successful use of eligible active techniques;
- a 100-point proficiency bar with overflow carry, capped by the effective capability ceiling;
- four ordinary mastery bands (初境 / 小成 / 大成 / 圆满) and 超然境 only after completing the bar at the current capability ceiling;
- a 24-hour per-command practice cap.

These values are implementation coefficients for deterministic testing only. They are not accepted global balance. The full category-specific hourly EP curves, aptitude/attribute modifiers, rarity/value bands, profession and special-scene profiles, and world-generation distributions remain outstanding and must be derived against the existing game numeric model and the supplied technique-value specifications before balance acceptance.

## 4. Verification state

A blocking PRE-01/02 GitHub Actions workflow checks:
1. every file in the immutable R1 source manifest;
2. dependency installation;
3. full TypeScript check;
4. Vite production build;
5. V387 progression-rule contract;
6. focused pre-existing technique, NPC, dual-mode, unified-relationship, LCSE boundary and persistence regression scripts.

Run `51389200866` passed its then-current full blocking gate. Subsequent commits changed legacy-tier migration/effect projection and must be validated by a newer run before the feature branch is described as green.

No browser interaction test, Windows packaging test, real old-save import/recovery, long WorldTick soak, or production verification is claimed here.

## 5. Outstanding PRE-01/02 closure work

- Re-run and pass blocking CI on the exact latest branch head.
- Add integration tests for new book acquisition, legacy book upgrade, explicit training, NPC practice, NPC insight, faction academy grant, combat and passive runtime projection.
- Verify all effect-profile consumers; no raw V2 potential profile may escape through a legacy consumer.
- Verify faction academy eligibility checks optional minimum enlightenment/cultivation before spending time/currency/budget.
- Verify old V1 practice/readback contract compatibility and all legacy save shapes.
- Close the actual dual-scene calculation/transaction/readback call path. The current resolver helper alone is not a completed dual-cultivation scene integration.
- Derive and implement the approved ordinary/spirit hourly progression curve and aptitude/attribute scaling; do not treat provisional V2 coefficients as final.
- Add category-wide technique schema/library templates, rarity bands, item/book generation constraints, and world/NPC consumers (PRE-03 and dependent stages).
- Run browser/runtime and old-save regression before any stage ZIP can be accepted.

## 6. Release decision

`PRE-01/02 = IMPLEMENTED IN PART / INTEGRATION IN PROGRESS / NOT RELEASE ACCEPTED`.

This branch must remain isolated until code review, exact-head blocking CI, integration/readback tests, browser runtime, and save-compatibility tests all pass.
