# Pre-V20.72.0 — Technique Schema, Effect Modes and Unified Library Design

Status: design contract to complete before wiring the library UI or any new generation flow.

## A. Domain invariants

1. Technique potential rank and running rank remain separate. A rank-7 book can be learned, owned, equipped and selected by a rank-3 character; it begins at running rank 1 and cannot run above rank 3. Spirit-related techniques are capped by both cultivation rank and spirit rank.
2. The existing two-mode dispatch and its scene entry/exit flow are immutable. Content generation may use an existing mode only when the authored technique flags and scenario explicitly require it; it may not silently switch modes.
3. Every technique with a dual-cultivation flag must also be female-exclusive. Dual-marked techniques are scene-scoped: no combat, enemy, movement, defense, ordinary solo-growth, or general passive combat-stat effect. The female main heart method may have both its ordinary cultivation-growth state and a separate dual-scene growth multiplier; these are distinct fields and consumers.
4. Female-exclusive without a dual flag is a separate, broader classification. It can include movement, defense, killing, auxiliary or secret-art techniques, but is usable only by female characters and never contributes to a dual scene. It must not introduce seduction/desire effects into combat.
5. A non-dual ordinary technique has no dual-scene eligibility. A dual flag without female-exclusive is invalid. A dual-flagged technique must not be an enemy attack or combat slot ability.
6. Each non-pure-state technique has at most one skill mode: active OR passive, never both. It may additionally carry pure state modifiers. Pure-state techniques carry no active/passive skill payload.
7. Main cultivation heart methods and spirit cultivation methods are state-only and have no combat skills. Killing techniques are active-only. Movement and defense techniques are passive-only. Burst arts and dual arts may be active, passive or pure-state, but only one of those modes per technique. Dual active/passive payloads execute only in the dual scene.
8. The numerical effect payload is deterministic and schema-validated. AI generation may supply descriptive text, not arbitrary effect keys, formulas, rank gates or numeric multipliers.

## B. Canonical technique schema

The shared definition should contain:

- stable `templateId` and schema/ruleset version;
- name, description and optional scene-description variants;
- category and subcategory;
- potential tier (1–12), rarity (1–5: white, blue, yellow, purple, red), attribute/element requirements;
- `femaleOnly` flag and independent `dualCultivation` flag;
- one `effectMode`: `active`, `passive`, or `state`;
- a typed deterministic effect payload;
- learning prerequisites, explicit minimum cultivation requirement (optional), aptitude and profession gates;
- source/provenance, lifecycle status and optional reference-example IDs.

`femaleOnly` and `dualCultivation` are independent flags with the invariant `dualCultivation => femaleOnly`. Runtime access distinguishes a female protagonist/female NPC from the stricter female-NPC-only dual participant rule.

## C. Category/effect-mode contract

| Category / branch | Allowed mode | Runtime scope |
|---|---|---|
| 主修心法 | state only | ordinary cultivation growth; optionally separate dual-scene growth if dual-marked and female-only |
| 精神修炼 | state only | spirit growth, capped by cultivation and spirit ranks |
| 杀法：physical / energy / mental | active only | combat execution only |
| 身法 | passive only | dodge/movement/escape/flight attributes |
| 防御：body / spirit / elemental-energy | passive only | corresponding defense/health attributes |
| 辅助：增幅 | active OR passive OR state | selected effect mode; passive/state modifiers never leak into combat execution |
| 辅助：遁法 | active OR passive OR state | movement/escape modifiers; active execution is non-combat utility |
| 辅助：双修 | active OR passive OR state | dual-scene only; female-only; never enemy/combat |
| 辅助：悟性 | state only | enlightenment growth |
| 辅助：延寿 | state only | lifespan modifier; one-time lifespan grant remains a separately validated effect |
| 秘术：增幅 / 遁法 | active OR passive OR state | mode-scoped |
| 秘术：双修 | active OR passive OR state | dual-scene only; female-only; never enemy/combat |
| 秘术：悟性 / 延寿 / 增强资质 | state only | corresponding progression/lifespan/aptitude modifier |
| 秘术：爆发绝招 | active OR passive OR state | active damage only when active mode and valid combat channel; passive/state modes cannot become attacks |

No category may combine active and passive modes. A technique may have an active or passive mode plus independent pure-state modifiers, but the state payload cannot smuggle in an effect belonging to a forbidden scene.

## D. Numeric template system

All effects are computed from a versioned rule pack using category, subcategory, potential/runtime tier, rarity, proficiency, mastery realm, attribute affinity and relevant character attributes. Rarity affects a defined range; it is not a free-form multiplier supplied by generated text.

The clean R1 baseline already has a versioned numeric foundation in `TECHNIQUE_RULESET_V1`. It must be treated as the starting point for balancing, not silently replaced by a new formula:

- Growth bonus (basis points): `300 + (tier − 1) × 220 + (qualityTier − 1) × 90 + proficiency × 2`, clamped at 5,000 bps.
- Combat bonus (basis points): `200 + (tier − 1) × 120 + (qualityTier − 1) × 60 + proficiency × 1`, clamped at 2,500 bps.
- Therefore, with the current R1 constants and proficiency 0–100, the growth intervals by quality are 300–2,920; 390–3,010; 480–3,100; 570–3,190; and 660–3,280 bps. Combat intervals are 200–1,620; 260–1,680; 320–1,740; 380–1,800; and 440–1,860 bps.
- R1 currently uses these derived values differently by category/subcategory: main cultivation and spirit cultivation use growth fields; defence/movement/killing use combat fields; auxiliary/secret-art effect kinds map to category-specific state modifiers, with explicit caps such as dual/enlightenment/aptitude and burst. Preserve these meanings and consumers while introducing the potential/runtime rank split.
- R1's existing ordinary mastery representation is `proficiency 0–100` with `subTier 1–4` derived in quarter bands (0–24, 25–49, 50–74, 75–100). It does **not** currently implement a fifth `超然境` or a 1.25× supernal multiplier. The stage document requires 超然境, but its exact numeric coefficient is not specified there. Any coefficient is a new, explicitly versioned balance proposal and must be validated against current game numbers; it must not be described as an existing R1 rule.
- Dual-scene growth, lifespan grants, aptitude changes and burst damage have independent category-specific fields/caps. Do not represent them by reusing a general combat or growth field.

The numeric templates need category-specific fields and unit semantics (bps, days, fixed attribute points, damage channel and ratios). Reuse a generic number only where the effect meaning and actual consumer are identical. These R1 formulas provide the existing baseline; they do not yet constitute the full PRE-01 category/rarity template system.

## E. Unified library and editor

The game should have one canonical Technique Library / Definition Registry, not separate independently authored copies in CharacterScreen, faction academy, faction library, NPC insight, world generation and item templates.

Library operations: create, edit, duplicate, retire/delete-if-unreferenced, search/filter, validate, bulk edit, bulk one-click completion and inspect references. A definition referenced by a book, faction offer, learned ability, NPC memory or save cannot be hard-deleted; it is retired/versioned while historical records retain their snapshot.

Faction screens should select a library definition and create a faction-specific offer/reference. If the player creates a technique from a faction screen, the unified library selector should open rather than creating a second isolated editor.

Manual template editing and AI one-click completion share the same validated schema. AI may enrich name/description/scene text and variety; all numeric effects, category/mode constraints, female/dual flags, prerequisites and runtime scopes are locked by deterministic rules. Batch completion must preserve one-to-one template identity and reject the entire invalid candidate batch or isolate invalid candidates before any authoritative write.

Two reusable reference collections are required: `ordinary-female-exclusive-technique-examples` and `female-dual-technique-examples`. Examples are guidance, not copyable templates. Ordinary female-exclusive combat techniques use the ordinary generation path; dual-marked female techniques use the existing intimacy-mode path and only where the dual scene requires it. All outputs pass the global content policy and the dedicated female-description policy before entering the library.

## F. Compatibility and migration

- Existing `AbilityRecord.tier` remains the attained/runtime mastery rank; new `potentialTier` is additive.
- Legacy records without potential keep their historical tier as the initial potential ceiling; runtime projection is capped without mutating the record.
- Legacy dual flags are inferred only from explicit known effect kinds/subcategories, never from descriptive text.
- Legacy effect payloads are converted through an allowlisted mapping. Unknown fields fail closed; they are not silently treated as state effects.
- New mode/flag fields are optional during hydration and normalized using category defaults. Invalid combinations are rejected with a field-level reason.
- No save-schema version bump is made until all old-save fixtures and real browser migration tests are available.

## G. Required test matrix

- Every category/subcategory has a valid default effect mode and rejects invalid combinations.
- Main/spirit cultivation cannot acquire active combat skills.
- Killing cannot become passive or state-only; movement and defense cannot become active.
- Burst and dual arts allow exactly one of active/passive/state.
- Dual implies female-only, only female NPC participants qualify for dual scene use, and dual effects never reach combat or ordinary passive projection.
- Female-exclusive non-dual techniques work for female characters and are rejected for male characters across learning, use, equipment and scene entry.
- Rank-3 character can learn/equip a rank-7 heart method; it starts at rank 1 and is capped at rank 3.
- Spirit techniques are capped by both cultivation and spirit ranks.
- Every rarity/category formula stays within its configured interval and unit cap.
- Library edit/retire operations preserve referenced historical definitions and provenance.
- AI completion cannot modify locked numerical or eligibility fields and all generated strings pass the global content policy.


## H. PRE-01 root-cause correction: elemental-energy defense is a distinct channel

### H.1 R1 source defect

The R1 category taxonomy already distinguishes 精神防御 and 元素能量防御, but the implementation did not:
- createTechniqueEffectProfile wrote 元素能量防御 into externalDefenseBonusBps;
- numericCalculationRules projected externalDefenseBonusBps into totalExternalDamageReduction;
- combatCalculator selected external reduction for physical damage and internal reduction for both energy and mental damage.

Consequently an elemental-energy defense method incorrectly increased physical external defense, while the combat resolver had no distinct energy-resistance field. This is a real category-to-consumer mismatch, not a request to rebalance the existing general combat formula.

### H.2 Bounded correction

The R1 candidate adds:
- elementalDefenseBonusBps as a distinct technique runtime effect;
- TECHNIQUE_EFFECT_SCHEMA_VERSION=2, separate from TECHNIQUE_RULESET_V1, so the existing growth/combat coefficients remain unchanged;
- baseEnergyDamageReduction and totalEnergyDamageReduction on the calculated CombatStats projection;
- an energy-specific resistance branch in combatCalculator. When no explicit elemental-defense technique is equipped, energy resistance defaults to the old internal resistance, preserving existing baseline behavior;
- a legacy adapter: a V1 spirit_technique/元素能量防御 profile that stored externalDefenseBonusBps is projected to elemental energy resistance and excluded from physical external resistance. The saved profile itself is not rewritten.

The general amplification profile is deliberately unchanged; it does not gain an unrequested new elemental-defense bonus. Unknown effect-schema versions fail closed. The new field is allowed only on spirit_technique/元素能量防御.

### H.3 Evidence

- tests/v335-technique-runtime.test.mjs now verifies new V2 profile shape, legacy V1 value preservation, no leakage into physical/internal defense, distinct energy resistance, and combat damage resolution across physical/energy/mental channels.
- test:v335-technique-runtime passed on the final candidate and on a clean R1 replay with the incremental patch applied.
- test:v239-dual-mode-preservation, test:v336-npc-practice, test:v337-npc-practice-worldtick, test:v338-npc-insight-rules, test:v339-npc-insight-worldtick, test:v340-npc-book-study-rules, test:v341-npc-learning-transaction-integration, test:v342-npc-book-study-worldtick, test:v360-spirit-progression, test:v239-faction-admission and test:v385-technique-insight-faction-regressions also passed after this change.
- Ten changed TypeScript files passed transpile diagnostics. The selected strict service check retains exactly the 653 pre-existing R1 diagnostics and introduces zero new diagnostic keys.
- Full project typecheck/build and browser/Windows runtime remain blocked by missing Vite dependencies and are not claimed.

This closes one PRE-01 sub-requirement only. It does not complete the full technique taxonomy, effect-mode registry, numeric rarity templates, unified library or PRE-01 acceptance.


## I. Canonical category template matrix for PRE-01

The registry must cover the complete R1 taxonomy exactly; no new category may be invented by an AI completion prompt. The following is the authoritative first-pass matrix. “Default” is the safe template mode; flexible rows require an explicit selected mode in a new definition.

| Category | Subcategory | Default mode | Allowed modes | Effect kind / constraints |
|---|---|---|---|---|
| technique | 主修心法 | state | state | no active/passive skill; may optionally carry female-NPC-only dual-heart marker; ordinary cultivation growth remains available, additional dual growth is scene-only |
| technique | 杀法 | active | active | physical/energy/mental damage mode and matching combat channel required |
| technique | 身法 | passive | passive | movement, dodge, escape and flight; no attack payload |
| technique | 防御 | passive | passive | body/external defense only |
| technique | 辅助功法 | state | state/active/passive | amplification, evasion, dual, enlightenment or lifespan effect kind; dual branch is female-NPC-only and scene-bound |
| spirit_technique | 精神修炼 | state | state | spirit growth only; runtime ceiling uses both cultivation and spirit ranks |
| spirit_technique | 精神攻击 | active | active | mental damage channel only |
| spirit_technique | 精神防御 | passive | passive | internal/mental defense only |
| spirit_technique | 元素能量防御 | passive | passive | elemental-energy defense channel only; never physical external defense |
| spirit_technique | 探查与屏蔽探查 | passive | passive/active | passive awareness or explicit active non-combat scan; no attack channel |
| secret_art | 增幅秘术 | state | state/active/passive | amplification effect kind |
| secret_art | 遁法秘术 | active | state/active/passive | evasion/mobility effect kind; active use is non-combat utility unless a separate authored rule says otherwise |
| secret_art | 双修 | state | state/active/passive | dual effect kind; female-NPC-only; all effects are dual-scene-only |
| secret_art | 悟性秘术 | state | state | enlightenment growth only |
| secret_art | 延寿 | state | state | lifespan modifier/grant; fixed days and growth multipliers remain distinct units |
| secret_art | 增强资质 | state | state | aptitude growth only |
| secret_art | 爆发绝招 | active | state/active/passive | burst effect kind; only active mode may carry a combat channel; passive/state variants cannot become attacks |

### I.1 Effect-mode and flag invariants

1. A definition stores exactly one skill effect mode: state, active or passive. It cannot carry both active and passive skill payloads.
2. State modifiers are a separate payload. A technique with active or passive skill mode may also carry state modifiers, but state modifiers cannot smuggle in a combat/dual effect outside its permitted scope.
3. femaleOnly and dualCultivation are independent flags. femaleOnly without dualCultivation is a valid ordinary female-exclusive technique.
4. dualCultivation implies femaleOnly and femaleNpcOnly. A dual marker cannot be inferred from prose.
5. Dual auxiliary/secret-art definitions are dual-scene-only: no enemy target, combat channel, solo passive projection, ordinary movement/defense slot or non-dual scene use.
6. A dual-marked main heart is the special state-only case: its ordinary cultivation growth remains usable for the female NPC's own cultivation; only the additional dualCultivationGrowthBonusBps is available during the dual scene. It still cannot be used as an attack or general combat passive.
7. A female-exclusive non-dual movement/defense/attack technique remains on its ordinary category path and must not enter the dual-scene selector.
8. For active combat templates, damageMode and combatChannel must agree. For active non-combat utility, both are absent. Passive/state templates reject attack damage payloads.
9. The new definition validator rejects unknown category/subcategory, unsupported effect kind, invalid tier/quality, invalid mode/flag combination and unknown effect-schema version before any store write.

### I.2 Quality and potential bands

- potentialTier is a definition ceiling from 1 through 12; it is not the learned runtime tier.
- qualityTier is 1 through 5, with stable labels 白、蓝、黄、紫、红. These labels are presentation metadata; numeric rules use the integer tier.
- The existing TECHNIQUE_RULESET_V1 growth/combat formulas and their per-quality intervals in section D remain the only accepted coefficient baseline until a calibrated new ruleset is approved.
- The new template registry records the intended numeric unit and cap for each effect field. It does not accept free-form multipliers from AI text.
- Attribute affinity is explicit metadata used by the future numeric ruleset. It must not silently alter the current R1 coefficient formula until a separate calibrated version is tested.

### I.3 Runtime progression formula candidate (PRE-02 design; not implemented by this registry)

The stage document's stated factors can be expressed as a deterministic, replayable progression rule:

`hourlyProgress = wisdomBaseRate × rankGapMultiplier × elapsedTrainingHours`

`rankGapMultiplier = 1 + 0.20 × max(0, characterCapabilityTier − currentRuntimeTier)`

Successful active uses contribute a separately credited amount:
`totalProgress = hourlyProgress + uncreditedSuccessfulUses × perUseProgressCredit`.

- wisdomBaseRate is resolved from the authoritative悟性/悟性等级 rule pack, not generated text.
- characterCapabilityTier is cultivation tier for ordinary cultivation techniques and min(cultivation tier, spirit tier) for spirit techniques.
- elapsedTrainingHours is the committed time delta, not the planned duration.
- only successful committed active uses increment uses; creditedUseCount is advanced atomically with progress to prevent double credit.
- effective runtime ceiling is min(potentialTier, characterCapabilityTier). The book/offer potential does not itself grant mastery or impose a minimum enlightenment requirement.
- ordinary mastery remains 初境/中境/后境/大圆满. 超然境 is a separate fifth state only when runtime tier equals the character's capability ceiling and the rank is fully mastered. No new 1.25× coefficient is approved by this formula.
- The coefficient 0.20 is the user's example/required initial rank-gap rule. wisdomBaseRate, perUseProgressCredit and long-horizon caps still require calibration against R1 EP rates, one-hour NPC WorldTick practice, book-study durations and academy quotas before implementation.

This formula is a PRE-02 design candidate, not an implemented or accepted algorithm. The existing R1 source still uses the legacy addTrainingProficiency path until all player/NPC/faction consumers and old-save fixtures are migrated together.
