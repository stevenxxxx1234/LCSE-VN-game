# PRE-09/V467 — Profession Definition / Career Catalog Foundation

## Unit identity

- Unit: `PRE-09/V467`
- Parent commit: `145233b725be21d6ff4fd2da5601f9360a18e9a7e061a4006323b6c2c594d31f`
- Branch: `feature/pre-01-02-technique-progression`
- Acceptance run: pending at push time.
- Scope: introduce a distinct, versioned profession-definition catalog and validation boundary. This does not replace the live `types.Profession` employment contract.

## Requirements traced

From `docs/ROADMAP_V20_72_0_TO_V20_80_0.md` PRE-09 and the detailed V20.72–V20.80 expansion (profession editor, skill tree, admission gates, progression, books/courses/facilities, gender-exclusive and unique profession rules):

- Life occupations use exactly five career grades: 初级、中级、高级、专业级、职业级.
- Cultivation professions use twelve career grades.
- Career grade is independent from current Ability/Skill rank. Current `life_profession` Ability catalog remains 9 skill ranks and cultivation profession skills remain 12; V467 does not modify either existing limit.
- A profession definition carries the typed skill-tree links, entry requirements, qualification/tool/facility/course/book/job references, salary policy, promotion, transfer, retirement, gender, private-service and uniqueness policies.
- Any name/definition containing “女性/女” is explicitly female-only. A female-only reference template stays marked female-only.
- AI proposals are blocked from changing the current definition's locked qualification, numeric, gender, salary, career cap, private-service and uniqueness fields, or changing the lock set itself.
- Catalog validation rejects forbidden global-world content, invalid skill subcategories, track/category mismatch, skill-tree cycles, dangling references, invalid grade structures, duplicate IDs and conflicting globally unique profession/ability claims.

## Source boundaries preserved

- New file: `domain/professionDefinitionCatalog.ts`.
- Existing live `types.Profession` remains the employment-contract object created/managed through `services/professionalService.ts`.
- Existing `ABILITY_CATEGORY_CATALOG`, `life_profession` rank cap (9), cultivation skill cap (12), faction academy learning rules, five-tier organization position grade, C-layer hiring, shared Character and shared story/erotic relationship data are unchanged.
- The seed catalog consists of 13 non-active template records (six ordinary life-profession templates, one female-exclusive personal assistant template, one blank female-erotic reference template, and five cultivation-profession templates). The blank female-erotic reference is not an active career and does not authorize or trigger a mode switch.
- Every string leaf in the profession definition (including skill subcategory and hidden metadata) runs through the existing global content policy. A supplementary occupation-domain guard rejects cooking/food processing, animal husbandry/training, hunting/fishing and related occupations not fully enumerated by the general lexicon.
- The female private-service threshold and exactly-one-target policy are included in that seed's AI lock set.
- Seeds intentionally exclude animal/animal-derived, food/cooking/food-processing, animal-training and prohibited supernatural professions.
- All seed entries are `template`, not active profession or world facts. No migration, store write, job opening, employment contract, AI execution, or world-evolution activation is added by this unit.

## Intentionally not claimed complete

V467 establishes only the registry/data contract and its deterministic validation. The editable persistent Profession Library UI, canonical per-profession skill library, Qualification/Course/School/Book and facility registries, contract-level private-service target, relationship-triggered resignation review, unique-ability world reservation transaction, batch AI completion/proposal acceptance, and world-evolution evidence pipeline are subsequent PRE-09 units. No PRE-09 or PRE-stage acceptance is claimed.

## Verification

- Added `tests/v467-profession-definition-catalog.test.mjs`.
- Added `test:v467-profession-definition-catalog` and a corresponding feature workflow step.
- The test covers seeded catalog validation, the distinct 5/12 career-grade scales, ability-rank separation, female-only title enforcement, private-service metadata, blank non-active female-erotic reference, skill-tree integrity/cycle detection, qualification references, salary ranges, global content policy, uniqueness collisions, AI locked-field enforcement, versioning, deterministic fingerprint and immutable seed access.
- Full branch Actions remains the authoritative result for strict TypeScript/build and historical PRE regressions; browser E2E, Windows runtime, full-save migration and final PRE acceptance remain open gates.


## V467 correction note

The first full Actions run exposed a validator mismatch: human-readable catalog tags were passed through the identifier-only validator. The V467 seed records intentionally use localized display tags, not IDs. V467 now validates tags as non-empty unique text while keeping ID validation for actual references. The same CI run also verified all existing PRE-01–12 regression steps up to the V467 gate; a fresh run is used for the corrected catalog.
