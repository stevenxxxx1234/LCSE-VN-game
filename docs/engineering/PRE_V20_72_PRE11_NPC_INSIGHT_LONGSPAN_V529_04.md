# PRE-11/V529-04 — Production NPC Insight in 1-Year / 10-Year WorldTick Cruise

## Unit boundary

- Extends the existing `PRE-11/V529-01` long-span Cruise/WorldTick integration and `V529-02`/`V529-03` production work-attendance and owned-book-study coverage.
- Does not duplicate `V338` NPC insight candidate/contract rules or `V339` scheduler/executor-boundary assertions. This unit exercises the production insight path through the same real daily Cruise/WorldTick orchestration.
- It does not change the player-facing insight action, candidate ordering, duration, or ability-generation rules.

## Production path and fixture

- Production `handleStoryCruiseAction` → daily `advanceTimeAndWorld` → NPC intent/goal reconciliation → `createNpcInsightGoalContract` → WorldTick task enqueue/ready transition → `executeReadyNpcInsightTasks` → production `executeNpcInsightDuringWorldTick`.
- Adds one separate male NPC with valid enlightenment aptitude and no pre-existing skills. Existing protagonist and female work/book-study NPC fixtures remain unchanged.
- The deterministic Store/ECS, outer authoritative-mutation/TurnTransaction wrapper and archive repository remain test adapters. The ability service, insight rules, action handler, scheduler and WorldTick runtime task transitions are production code.

## Required assertions

- At least one real insight action executes in both 360-day and 3,600-day game-calendar simulations.
- Every task ID and generated ability ID is unique; each generated ability remains in the authoritative NPC skill state.
- Each ability retains `source: 悟道` and its exact `learningSources` enlightenment provenance; each execution has one corresponding authoritative NPC learning memory.
- The male NPC never receives `femaleOnly`, `femaleNpcOnly` or `dualCultivation` abilities. Female-only dual-heart insight remains governed by the existing female-specific candidate template and is not broadened.
- Existing work attendance, owned-book study, salary, passive income, cultivation, relationship projection and archive-adapter assertions remain active.

## Validation status

- Test: `tests/pre11-real-worldtick-cruise.integration.test.mjs` (existing `test:pre11-real-worldtick-cruise`; no new runner).
- CI status: PENDING on the source commit; no closure is claimed until the targeted step and full workflow pass.
- Real-browser/IndexedDB restore and production database/transaction adapters are outside this unit.

**Status: IMPLEMENTED / CI_PENDING for PRE-11/V529-04. PRE-11 remains OPEN.**

## R1 — Canonical template metadata readback correction

- Run #1417 / `52458854955` initially failed at the first production NPC insight with `NPC_INSIGHT_AUTHORITATIVE_READBACK_MISMATCH`.
- Source tracing showed that the insight contract intentionally omits optional false/default template metadata for ordinary male abilities, while `resolveTechniqueDefinitionMetadata` materializes canonical boolean defaults and category-specific mode/scope values. The executor incorrectly compared the materialized authoritative record against raw optional `undefined` fields.
- `executeNpcInsightDuringWorldTick` now resolves the exact template metadata once and uses that canonical result for ability construction and both in-transaction/post-command readback. Female-only and dual-cultivation flags remain false for ordinary male templates and true only where the female dual template requires them; no eligibility rule was relaxed.
- The long-span test now requires at least two real insight completions and verifies the `精神修炼` category, exercising both explicit and template-default effect metadata.
- Corrective source commit is pending CI; V529-04 remains **CI_PENDING** until the targeted step and complete workflow pass.

## R2 — Focused template-default fixture

- Run #1418 passed TypeScript/build and the preceding regression gates, but the long-span assertion requiring multiple insight completions was too strong: the production fixture only guarantees one deterministic insight target in this acceptance case.
- The fixture now pre-owns an ordinary main-heart method, making `精神修炼` the first eligible insight target. This isolates the intended canonical default-mode/default-scope readback path without asserting repeated autonomous goal refresh that this unit does not need to prove.
- Acceptance is one or more production insight executions in each span, exact provenance/memory/readback, unique IDs, and male exclusion of all female-only/dual-cultivation flags. No production insight cadence or NPC goal-priority rule is changed.
- The corrected targeted integration is pending the next CI run; V529-04 remains **CI_PENDING**.

## R3 — Remove practice-goal interference from the insight fixture

- Run #1419 showed that merely pre-owning a main-heart technique introduced a competing autonomous practice goal; the fixture then selected that goal instead of the insight action. The production priority/arbitration rule is not being changed.
- The fixture now pre-owns a fully mastered V2 main-heart method (potential 1, proficiency 100, mastery realm 5), so it suppresses the main-heart insight candidate while also producing no further practice candidate. The first insight target is therefore the spirit-technique template-default path without introducing a competing practice intent.
- The test assertion now includes the NPC's final goals/current intent and insight-task statuses on failure, so a future arbitration issue is diagnosable from the CI log rather than inferred.
- This is fixture isolation only; production NPC intent priorities and practice rules are unchanged. CI_PENDING.

## R4 — Keep the default-template insight goal above the fixture's income goal

- Run #1420 exposed the remaining fixture arbitration issue: after the main-heart candidate was pre-owned, the next `spirit_technique` insight goal has priority 62, while an unemployed NPC's `earn_income` goal has priority 70. The scheduler correctly selected `search_job`; no insight task was expected under that goal ordering.
- The fixture now assigns the insight actor an active zero-salary research profession, so the existing `improve_ability` goal (priority 60) is the competing professional goal and the spirit-insight goal (priority 62) remains the higher valid intent. No employer, salary, hiring, or payroll mutation is introduced.
- The maxed main-heart record continues to suppress practice candidacy. This fixture change preserves all production goal priorities and proves the actual production WorldTick insight path under a valid NPC intent state.
- CI_PENDING.

## R5 — Legacy active-combat channel projection

- Run #1421 advanced past canonical template metadata readback but exposed `TECHNIQUE_ABILITY_REFERENCE_SNAPSHOT_MISMATCH:combatChannel` when the NPC reached an active-combat insight category.
- Root cause: `buildInsightTechniqueDefinition` intentionally projects legacy `AbilityRecord.damageMode` (`physical`/`energy`/`dual`/`mental`/`utility`) into the canonical definition channel, while `resolveAndValidateTechniqueAbilityReference` previously compared only `row.combatChannel` / `effectProfile.combatChannel`. A valid legacy ability with no explicit runtime channel therefore failed to match the definition that had been deterministically derived from its damage mode.
- The ability-reference validator now derives the same fallback channel (`physical`, `pure_energy`, `hybrid`, `mental`, `utility`) from the legacy damageMode when no explicit channel exists. It does not mutate the runtime effectProfile, damageMode, ratios, or combat behavior. Explicit channels still take precedence and mismatches still fail closed.
- The long-span test now requires both a spirit-technique template-default insight and at least one active-combat insight, then verifies the immutable definition's exact channel mapping.
- CI_PENDING; no closure claimed.

## R6 — Distinct names for multiple same-subcategory combat insight variants

- Run #1422 passed the new legacy-channel projection and reached the next legitimate candidate sequence, but the NPC then hit `已经掌握同名同类别能力，不能重复创建。`.
- The candidate resolver intentionally distinguishes multiple `technique:杀法` candidates by damage mode and elemental affinity (physical, elemental energy, pure energy). The generic name generator previously gave all of them the same `${affinity}元攻式` name, so the later valid candidate collided with the earlier learned ability. Weakening the duplicate guard or collapsing these candidate variants would have broken the existing design.
- `createInsightDraft` now derives distinct deterministic names for physical (`元破式`), elemental-energy (`元术攻式`), pure-energy (`纯能攻式`) and dual (`双相攻式`) kill-method variants. Explicit user-supplied names still pass through the existing duplicate check.
- The long-span integration now requires multiple kill-method variants, distinct names, and exact canonical channel references. Existing candidate order, damage modes, affinities and learning rules are unchanged.
- CI_PENDING.

## R7 — Align insight execution duplicate identity with candidate resolution

- Run #1423 passed the channel projection and unique-name changes but then exposed `NPC_INSIGHT_DUPLICATE_ABILITY_REJECTED` for the next valid `technique:杀法` variant.
- The candidate resolver intentionally treats kill methods as distinct by `(damageMode, elementalAffinity)` and auxiliary methods by `techniqueEffectKind`; the executor's post-definition duplicate guard incorrectly collapsed every ability with the same `(category, subCategory)`.
- Added one shared `matchesNpcInsightCandidate` identity predicate in `domain/npcInsightRules.ts` and reused it in both candidate resolution and the authoritative execution duplicate guard. The guard still rejects duplicate IDs and true duplicate candidate identities, while allowing only the already-defined distinct combat/auxiliary variants. The independent same-name/same-category guard remains in `buildInsightAbilityCandidate`.
- Long-span assertions already require multiple kill variants and unique names, so the production executor and candidate resolver are now tested against the same identity semantics.
- CI_PENDING.


## R8 — Category-derived mental channel assertion alignment

- Run #1429 passed the V390 channel-only physical/elemental/mental reference tests and the production insight executor's former `TECHNIQUE_ABILITY_REFERENCE_SNAPSHOT_MISMATCH:damageMode` failure no longer occurred.
- The long-span integration then reached its final definition-channel assertion and exposed a test expectation defect: the `spirit_technique/精神攻击` candidate intentionally has no legacy `damageMode` field; its canonical `mental` channel is derived from category/subcategory by `buildInsightTechniqueDefinition`.
- The validator's R8 fallback now mirrors that same category-derived mental channel. The long-span assertion is corrected to expect `mental` for this exact category while retaining explicit legacy damageMode mapping for physical/energy/dual/mental/utility records.
- This is a test expectation correction only; no candidate order, combat behavior, damage mode or insight rules are changed.
- Run #1429 / `52476404199`: source-level mismatch removed; final category-aware assertion correction is pending a new full CI run.
- **Status: IMPLEMENTED / CI_PENDING.** V529-04 remains open until the new targeted step and full workflow pass.


## R9 — Fixture-local NPC identity readback

- The first full aggregate run after V573's source-guard corrections reached the real 360-day/3,600-day PRE-11 integration entry point, then stopped in the test harness before its first scenario assertions: three book-study assertions referenced the `femaleNpcId` local from `createHarness` outside that function's scope.
- Corrected those three references to `current.femaleNpcId`, the active scenario fixture's authoritative identity. The global immutable `npcBookStudyItem` fixture remains unchanged.
- This is a test-harness scope correction only; production NPC simulation, work, book-study, insight, practice, social and world-tick code are unchanged.
- New full run #51 is queued for commit `5402b21...`; V529-04 and PRE-11 remain OPEN until the 360-day and 3,600-day scenarios pass and the full workflow completes.
