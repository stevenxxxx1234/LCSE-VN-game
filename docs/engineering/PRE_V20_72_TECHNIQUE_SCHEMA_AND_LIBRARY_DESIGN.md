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

The current preparatory runtime formula for rank/quality/proficiency-derived growth and combat bonuses is retained as the initial deterministic base. Its valid output envelope is:

- Growth bonus range by rarity across ranks 1–12 and proficiency 0–100: quality 1 = 300–2920 bps; quality 2 = 390–3010; quality 3 = 480–3100; quality 4 = 570–3190; quality 5 = 660–3280.
- Combat bonus range by rarity across ranks 1–12 and proficiency 0–100: quality 1 = 200–1620 bps; quality 2 = 260–1680; quality 3 = 320–1740; quality 4 = 380–1800; quality 5 = 440–1860.
- At the current character ceiling, 超然境 multiplies derived technique bonuses by 1.25. The final value remains subject to category-specific caps.
- Dual-scene growth, lifespan grants, aptitude changes and burst damage have independent category-specific caps; they must not be represented by reusing a general combat or growth field.

The numeric templates need category-specific fields and unit semantics (bps, days, fixed attribute points, damage channel and ratios). A generic template may be reused only when the effect's meaning and consumer are identical. Do not apply one generic number to unrelated concepts such as movement speed, lifespan, aptitude and damage.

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
