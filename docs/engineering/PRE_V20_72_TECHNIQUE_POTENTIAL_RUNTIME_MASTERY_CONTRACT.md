# Pre-V20.72.0 — Technique Potential, Runtime Rank and Mastery Contract

Status: engineering contract for the preparatory phase; not a release declaration.

## 1. Non-negotiable interpretation from the stage specification

A technique/book's rank is its **potential ceiling**, not a learning/admission requirement based on the character's current cultivation rank. A character at cultivation rank 3 may learn, own, equip and select a rank-7 main cultivation method. The method begins at runtime rank 1 and can be trained only up to runtime rank 3 while the character remains rank 3. It must not be rejected, hidden, unequipped or made wholly ineffective merely because its potential exceeds the character's current rank.

The character's rank is a ceiling on the method's *current runtime rank and effects*, not a gate on possession or learning. Explicit authored `minimumCultivationTier` requirements remain separate rules and continue to apply when present. Existing enlightenment/aptitude/prerequisite requirements remain separate and are not silently removed by this rank separation.

For spirit-related methods, current runtime rank must not exceed either the character's cultivation rank or spirit rank. The effective ceiling is the lower of the two, further bounded by the book's potential. This applies to spirit cultivation, spirit attack and spirit defense techniques.

## 2. Distinct rank dimensions

- `potentialTier`: highest rank supported by the source book / technique definition.
- `tier`: attained technique mastery/runtime rank (for newly learned potential-ranked techniques, starts at 1).
- Character cultivation rank: maximum current runtime rank for ordinary techniques.
- Character spirit rank: an additional maximum for spirit techniques; it never replaces the cultivation ceiling.
- `qualityTier`: rarity/quality, independent of both rank dimensions.
- `proficiency` and mastery sub-realm: progress within the currently attained technique rank; not a substitute for cultivation EP, spirit EP, quality or book potential.

Legacy records without `potentialTier` are ambiguous because the historical `tier` field represented both book rank and attained rank. Migration must preserve the historical value as the initial potential ceiling and must not grant an automatic rank-up. Runtime effects must be bounded by the character's current capabilities. No destructive save rewrite or rank reset is allowed without a versioned migration and proof of compatibility.

## 3. Training progression requirements

Each technique rank has four ordinary mastery realms: 初境、中境、后境、大圆满. At the character's current runtime ceiling, completing 大圆满 unlocks the additional 超然境 and its configured effect bonus. When the character later advances beyond the technique's previous ceiling, a completed 超然境 rolls forward to the next technique runtime rank at 初境; the technique must not remain permanently stuck at the former character ceiling.

Training progress is determined by all relevant factors specified in the stage document:

1. a deterministic base rate derived from the character's fixed enlightenment value;
2. a gap bonus based on the difference between the character's current supported rank and the technique's current running rank: each rank of gap adds 20% of the base rate (e.g. a rank-3 character training a rank-1 technique receives +40%; at rank 2 the bonus is +20%; at rank 3 it is +0%);
3. actual training time;
4. successful uses of an active technique, counted exactly once (not re-awarded every training session).

The coefficients, rounding, caps, and progression contract are versioned, deterministic and covered by tests. The implementation keeps non-technique combat/profession progression semantics unchanged.

## 4. Runtime effects and execution

Passive stat projection, selected main/spirit methods, active combat techniques, secret-art effects, and any future scene-specific effects use one shared effective-runtime-state resolver. The resolver clamps effect rank to potential and the relevant character ceilings without mutating or destroying the stored potential/mastery record. A high-potential method remains usable at the character's lower rank.

Female-only and dual-cultivation flags are orthogonal eligibility/scope constraints. This rank work must not alter the existing dual-mode dispatch, the original dual-scene flow, or the absolute content restrictions. A dual-cultivation marker remains female-only and scene-scoped; it must never become an enemy/combat effect.

## 5. Required regression matrix

- Rank-3 character learns, owns, equips and selects a rank-7 main method; it runs at rank 1 initially and never above rank 3.
- The same method progresses rank 1 → 2 → 3 through mastery; character breakthrough to rank 4 allows the method to roll forward to rank-4 初境.
- A character below the book's potential is not rejected solely for cultivation-rank mismatch.
- Explicit `minimumCultivationTier`, enlightenment, aptitude and prerequisite rules remain effective independently.
- Spirit method effective rank is `min(potential, attained mastery, cultivation rank, spirit rank)`.
- Legacy save with no `potentialTier` preserves its old value as potential; runtime clamps without downgrading saved state.
- A saved mastery rank above current character rank remains stored; runtime effects are capped and the record resumes when the character catches up.
- Successful active skill uses contribute once; repeated training does not count the same uses twice.
- Four ordinary realms and 超然境 have exact threshold, rollover and effect tests.
- Existing combat-category skill progression, profession progression, dual-mode routing, scene settlement, save/rollback and all original gameplay paths remain unchanged.

## 6. Progression coefficients: baseline and unresolved balancing decision

The **clean R1 source** currently defines effect-bonus coefficients in `TECHNIQUE_RULESET_V1`:
- Growth: base 300 bps; +220 bps per attained technique rank above 1; +90 bps per quality rank above 1; +2 bps per proficiency point; clamp 5,000 bps.
- Combat: base 200 bps; +120 bps per attained technique rank above 1; +60 bps per quality rank above 1; +1 bps per proficiency point; clamp 2,500 bps.

These are **effect-value formulas**, not the training-speed formula. They remain the reference baseline until PRE-01 numeric balancing is completed.

The stage specification fixes the shape of the new training-speed algorithm but leaves some calibration details to engineering:
- A deterministic base derived from the character's fixed enlightenment value.
- +20% of that base for each rank gap between the character's current supported ceiling and the technique's current runtime rank.
- Contribution from actual training time.
- Contribution from successful active-technique uses, exactly once.
- Four ordinary mastery realms and an additional 超然境 at the current character ceiling, with a substantially increased derived effect.

The proposed training-gain formula previously noted in this document (1.00 point/hour, +10% per enlightenment rank, +20% per runtime gap, +1 point per uncredited successful use) is only a **candidate calibration proposal**. It is not an R1 rule and is not yet accepted as the final game balance. Likewise, a 1.25× 超然境 effect multiplier is a candidate value only; the stage document requires a materially larger effect but does not specify 1.25×. Both need comparison against cultivation EP curves, existing ability effect values, NPC practice cadence, faction course cadence and long-horizon world progression before being frozen in a versioned ruleset.

The existing R1 representation derives `subTier 1–4` from proficiency quarter-bands. It does not have `subTier=5`. The new 超然境 must therefore be introduced as an explicit, versioned progression state with migration/readback rules, not treated as already present in R1.

## 7. R1 full source-to-consumer audit (read-only, 2026-12-23)

This section maps the frozen R1 source behavior before any PRE-02 rank-field implementation. File/line references are from the clean R1 tree, not the R2/R3 UI candidates.

### 7.1 Data model and canonical hydration

| Source | Current role | PRE-02 consequence |
|---|---|---|
| \`types.ts:67-75\` | \`Skill\` has generic \`tier\`, \`subTier\`, \`currentEP\`; no technique-specific potential or progression version | Keep \`tier\` generic for combat and profession skills; add technique-only fields additively rather than globally changing Skill semantics |
| \`domain/abilityCatalog.ts:55-78\` | \`AbilityRecord extends Skill\`; has category, quality, proficiency, effectProfile, eligibility and provenance; no potentialTier/mastery realm/version | Extend AbilityRecord with technique progression fields while preserving the base Skill contract |
| \`domain/abilityCatalog.ts:339-414\` | \`normalizeAbilityList\` is the canonical per-character skill hydration/normalization boundary; currently clamps \`tier\` to category max and \`subTier\` to 1–4 | This is the single canonical place for additive old-record normalization; must not erase old tier/proficiency or mutate other categories |
| \`stores/useCharacterStore.ts:427\` | Character Store sanitizes \`merged.skills\` through \`normalizeAbilityList\` | This is the persistence/hydration integration point; migration must round-trip here and through CharacterStore serialization |
| \`domain/characterRuntimeExtensions.ts:146-164\` | Runtime extension projection restores active technique IDs/loadout against sanitized skills | Keep active selections stable; effective rank must not remove an owned/high-potential method from the selection by mere rank mismatch |

### 7.2 Definition acquisition and learning gates

| Source | Current behavior | Required split |
|---|---|---|
| \`domain/abilityCatalog.ts:150-255\` | \`resolveBookAbility\` parses \`item.grade.tier\` as \`bookTier\`; effect profiles are generated from that tier | Preserve this as definition/potential metadata, not attained mastery |
| \`domain/abilityCatalog.ts:269-322\` | \`toAbilityRecord\` compares against bookTier and writes \`tier = max(existing.tier, bookTier)\`; a new book starts at bookTier | For new V2 technique records: potentialTier=bookTier, attained \`tier=1\`; on a higher-potential source, raise potential only and preserve runtime tier/proficiency |
| \`domain/abilityRules.ts:45-88\` | Universal enlightenment gate uses \`enlightenmentTier >= ability.tier\`; implicit cultivation gate uses \`category.requiresCultivation || ability.requiresCultivation ? ability.tier : 0\`; explicit \`minimumCultivationTier\`, aptitude, element and prerequisite checks are separate | Potential must not silently become enlightenment/cultivation minimum. Add explicit \`minimumEnlightenmentTier\` where authored. Keep explicit minimum cultivation, aptitude, profession, element, prerequisite requirements. Preserve non-technique and legacy contract behavior through model-version branch |
| \`services/abilityService.ts:720-770\` | Player book study resolves definition, calls \`toAbilityRecord\`, validates learning and commits through ability command | Must use the same versioned rank conversion and verify actual learned tier/potential separately |
| \`domain/learningSourceRules.ts:57-67\` | \`compareAbilityMastery\` compares generic attained \`tier\` then \`qualityTier\` | Do not globally redefine it. Add a technique-definition comparison for \`potentialTier\` + quality, retain this generic function for career/combat skills |
| \`domain/factionAcademyRules.ts:535-597\` | Academy study uses \`offer.tier\` for enlightenment gate, implicit cultivation gate, existing mastery comparison, study time and annual study quota | Split eligibility (explicit minimums) from study complexity/cost (offer potential). Retain \`offer.tier\` as curriculum duration and annual quota cost unless a balance review establishes otherwise |
| \`services/factionAcademyService.ts:153-205\` | \`toFactionAbilityRecord\` currently writes \`tier=max(existing.tier,offer.tier)\` and builds effect profile at offer tier | Same potential/runtime conversion as book study; offer remains a definition/reference snapshot |
| \`domain/factionLibraryRules.ts:1-160\` | Faction library offers create book items whose grade tier equals offer tier | Keep this mapping: book grade is potential tier. Do not repurpose market/offer tier as current runtime mastery |

### 7.3 Training and NPC progression

| Source | Current behavior | Required split |
|---|---|---|
| \`domain/abilityRules.ts:98-126\` | \`addTrainingProficiency\` adds one proficiency point per hour, moves \`tier\` after 100, and uses cultivation tier as cap for every cultivation-requiring category | Introduce versioned technique-only progression. Keep this legacy function/semantics for non-technique Skill categories until migration is explicitly covered |
| \`services/abilityService.ts:780-825\` | Player \`trainAbility\` always passes cultivation tier; writes tier/proficiency/currentEP/subTier and regenerates effect profile | Choose the capability ceiling by category; for spirit_technique use both cultivation and spirit ceilings. Add rule/character snapshot and progress readback |
| \`domain/npcPracticeRules.ts:82-174, 184-235\` | NPC practice selects main/spirit methods but both candidate planning and validation call \`addTrainingProficiency(... cultivationTier)\`; contract has no spiritTier snapshot | Spirit slot needs \`spiritTierAtPlanning\`, current spirit-tier revalidation, effective ceiling=min(cultivation,spirit,potential), result contract and replay/readback |
| \`services/abilityService.ts:836-925\` | NPC practice revalidates task, commits skill, performs two skill/selection/EP readbacks and only then updates memory | Preserve the transaction/readback order; extend snapshots with potential, runtime, mastery realm, progress and both rank ceilings |
| \`domain/npcInsightRules.ts:13-44, 75-149, 151-250\` | NPC insight candidate tier is currently \`min(cultivationTier,enlightenmentTier)\`; contract snapshots cultivation/enlightenment only; spirit candidates are not based on spiritTier | Separate candidate potential from runtime. Spirit candidates must include spirit-tier boundary and snapshot; do not expose dual branches to male NPCs (existing female gating stays protected) |
| \`domain/npcBookStudyRules.ts:92-129, 160-230\` | NPC owned-book study uses bookTier for candidate ordering/duration and generic mastery comparison; goal contract stores bookTier, cultivationTier and enlightenmentTier but no spiritTier | Keep bookTier as potential/reading complexity, compare potential for definition upgrades, and add spirit snapshot for spirit book eligibility where needed |
| \`services/abilityService.ts:445-510\` | NPC book-study readback currently compares final \`AbilityRecord.tier >= contract.bookTier\` | Must change to potential readback for V2 techniques; verify runtime rank did not jump to bookTier |

### 7.4 Effects, combat, equipment and projection

| Source | Current behavior | Required split |
|---|---|---|
| \`domain/techniqueRules.ts:1-25, 206-278\` | V1 growth/combat formulas use input tier, quality and proficiency; effect profile stores numeric derived values | Preserve V1 values for legacy rows. Introduce a versioned V2 calculation using effectiveRuntimeTier; potentialTier must not directly inflate live combat/passive effects |
| \`domain/techniqueRules.ts:280-390\` | Selected methods and loadout effects trust the stored V1 profile; resolver is passed character fields but selected resolver itself only reads skill/profile | Refactor to accept Character rank context and compute effective runtime tier without mutating stored records; keep authored non-derived metadata and permitted overrides |
| \`domain/numericCalculationRules.ts:55-165, 205-245\` | Passive cultivation/spirit, stats and lifespan consume \`resolveTechniqueRuntimeBonuses\` | All passive values must use the shared effective resolver; spirit growth must obey both cultivation and spirit limits |
| \`domain/combatAbilityExecutor.ts:1-60\` | Non-combat skill damage uses \`ability.tier\` directly; combat-category skills deliberately preserve V20.68 parity | Use effective technique runtime tier only for technique/spirit/secret-art attack channels; retain exact combat-category skill behavior |
| \`services/combatService.ts:115-146, 359-367\` | Combat revalidates ability learning/slot/resources, increments \`uses\` once in the committed combat mutation and readbacks the increment | Active-use progression credit can use this monotonic counter, but must add a separate credited-use watermark to avoid paying the same uses on every training action |
| \`services/abilityService.ts:1018-1056\` | Non-combat \`useAbility\` also increments \`uses\` inside an authoritative command | Both real use paths must remain the only sources of the counter; unsuccessful validation must not count |
| \`components/CharacterScreen.tsx:295, 449-500, 529+\` | UI shows \`tier\`, quality, proficiency and selected slots | Display book potential, current runtime, effective ceiling and mastery realm distinctly after the domain contract is stable; avoid unrelated panel refactors |
| \`components/FactionScreen.tsx:248, 707-747\` | Displays course/offer potential and uses skill tier for job qualification | Keep offer/book tier display as potential; keep actual job qualification based on attained profession skill tier |
| \`components/FactionOrganizationEditor.tsx:112-145, 267-295\` | Edits offer tier and regenerates a profile using offer tier | Keep editor tier as definition/potential, and validate mode/quality; do not make it edit a Character's runtime tier |

### 7.5 Non-technique scope quarantine

\`life_profession\`, \`cultivation_profession\`, and \`combat\` are stored in the same \`Character.skills\` array. Their \`tier\` has established semantics:
- profession level and hiring qualification (\`domain/professionRules.ts\`, \`services/professionalService.ts\`, \`domain/npcJobSearchRules.ts\`, \`domain/npcWorkRules.ts\`);
- faction job qualification and role checks (\`domain/factionAcademyRules.ts\`, \`components/FactionScreen.tsx\`);
- legacy combat-category attack parity (\`domain/combatAbilityExecutor.ts\`).

PRE-02 must be scoped to \`technique\`, \`spirit_technique\`, and \`secret_art\`. It must not globally change \`Skill.tier\`, \`compareAbilityMastery\`, or profession/job checks.

## 8. Proposed additive schema and compatibility policy (decision candidate)

The least disruptive schema keeps the existing \`tier\` as attained runtime/mastery rank for V2 techniques and adds:

- \`potentialTier\`: book/definition ceiling (1–12).
- \`progressionModelVersion\`: distinguishes old ambiguous rows from V2 semantics.
- \`masteryRealm\`: 1–4 ordinary realms and 5 for 超然境; retain \`subTier=1..4\` as compatibility projection for current readers.
- \`creditedUseCount\`: count of successful active uses already converted into training progress; initialize to existing \`uses\` for legacy hydration to avoid granting historical uses again.
- \`minimumEnlightenmentTier\`: optional, explicit learning gate independent of potential; absent in a V2 definition means no potential-derived enlightenment gate.

The category-specific effective ceiling is:
- \`technique\` and \`secret_art\`: \`min(potentialTier, current runtime progression ceiling, cultivationTier)\`.
- \`spirit_technique\`: \`min(potentialTier, current runtime progression ceiling, cultivationTier, spiritTier)\`.
- \`combat\` and all profession categories: retain current \`tier\` semantics and existing rules.

Compatibility:
1. Existing rows without a V2 marker are treated as legacy. Preserve their stored \`tier\`, \`proficiency\`, \`subTier\`, effectProfile and active selections; derive legacy potential no lower than their stored tier. Do not auto-grant rank or rewrite old effect payloads merely by reading a save.
2. New book/academy acquisition writes \`potentialTier=definition/offer tier\`, starts new runtime \`tier=1\`, and preserves existing attained tier/proficiency when upgrading a previously learned ability. Higher-potential sources raise potential only; they never directly raise attained rank.
3. The explicit minimum cultivation/enlightenment gates remain independent. New V2 items do not derive minimum requirements from potential. Legacy V1 behavior remains behind its progression-model adapter until the affected learning/usage paths and old-save fixtures pass.
4. Runtime effect projection caps without mutating the saved record. A higher stored mastery rank remains recoverable after character breakthrough.
5. No existing field is deleted, no global Skill.tier meaning changes, and no save schema version bump occurs before migration/rollback tests.

## 9. Progression/effect boundary and remaining decisions

- \`TECHNIQUE_RULESET_V1\` values are existing effect coefficients, not training speed. V2 training progress must have its own \`TECHNIQUE_PROGRESSION_RULESET_V2\` so the two are not conflated.
- Actual successful uses are already incremented by \`services/combatService.ts\` and \`services/abilityService.ts::useAbility\`; there is no credited-use watermark today. \`creditedUseCount\` must be updated atomically with the ability training transaction.
- The V2 progression calculator must consume a fixed enlightenment base, rank-gap multiplier \`1 + 0.2 * max(0, effectiveCharacterCeiling - runtimeTier)\`, elapsed training hours, and uncredited active uses. Calibration constants and any time/use weights remain unapproved until checked against R1 cultivation EP rates, NPC one-hour practice cadence, book-study durations, academy study budgets and long-horizon WorldTick.
- Four normal mastery realms map to proficiency quarter bands. 超然境 is not represented in the current \`subTier\` 1–4 contract; use the new \`masteryRealm=5\` state and roll it to the next runtime rank/初境 only after the character ceiling increases. Preserve \`subTier\` for old UI and non-technique skills.
- The exact high-order secret-art gate needs two separate predicates: definition eligibility (\`potentialTier >= 7 && qualityTier >= 4\`) and current effect availability (effective runtime rank and scene/channel policy). They must not be collapsed into one overloaded tier check.
- Dual-cultivation scene effects remain a separate PRE-04 execution boundary. The existing R1 ordinary passive projection currently consumes \`dualCultivationGrowthBonusBps\`; R3 removed this from the ordinary passive projection but its helper has no verified production caller. Do not port a helper-only patch. PRE-04 must trace the actual dual-scene settlement transaction before changing any consumer.
- NPC practice/insight/book-study contracts need ruleset/schema-version upgrades and snapshots of every rank input that affects the decision, including spiritTier for spirit methods. An old contract must fail closed or be handled by an explicit V1 adapter, not be silently reinterpreted as V2.

This audit is an engineering dependency map and candidate contract, not an implementation or release acceptance. PRE-02 code changes remain blocked on the complete consumer migration, targeted tests and source availability in the GitHub branch.
