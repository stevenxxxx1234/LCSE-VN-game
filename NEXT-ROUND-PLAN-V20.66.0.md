# NEXT ROUND PLAN — V20.66.0

## Completion status — 2026-12-15

This plan was executed as candidate `V20.66.0`. Numeric formulas were centralized with exact output parity against V20.65.70; 120 individual test scripts passed; the 30 protected source paths remain unchanged. See `V20.66.0-FINAL-ACCEPTANCE.md`, `V20.66.0-FORMULA-INVENTORY.md` and `V20.66.0-TEST-RESULTS.log`. Full application typecheck/build/browser/Windows launch remain unverified for the reasons recorded in final acceptance. The sole next baseline is the V20.66.0 candidate ZIP.


## Sole baseline

`VN-Simulator-V20.65.70-Unified-Domain-LCSE-Foundation-Candidate.zip`

Do not branch from V20.65.60 or older versions. V20.65.70 is the frozen LCSE foundation baseline. Re-read its final acceptance, unified architecture and cross-domain readiness before touching code. Do not rebuild MetaLogic, ThinkGraph, StructuralComputation, operator catalog, domain operation registry or provenance resolver unless a specific reproducible defect is found.

## Exact roadmap stage

**V20.66.0 — Numeric, Attribute and Growth Rules Unification** (roadmap fifth-stage deterministic domain rules). The goal is a single, deterministic, versioned numerical rule source that can be called by existing game code and later by LCSE domain adapters without changing player-facing flows or current balance.

## Required pre-edit audit

1. Re-read the existing `domain/numericRulePack.ts`, `domain/aptitudeRules.ts`, `domain/attributeRules.ts`, `domain/lifeCycleRules.ts`, `domain/professionRules.ts`, combat stat mapping and every current caller before editing.
2. Inventory every numeric field in active character, item, profession, world and save contracts; distinguish authoritative continuous values from display labels/projections.
3. Capture golden vectors from current formulas and test current V20.65.70 baseline before changes. The old behavior is the compatibility oracle unless a documented defect or explicit rule decision proves otherwise.
4. Map which formulas are pure and which are wrapped in Store/service code. Extract pure functions only when output parity is demonstrated. Do not rewrite the game action/dual-mode flow.

## Work packages

### P0 — Continuous EP and 12-tier boundary

- Keep EP as the continuous authoritative numeric value.
- Keep the current 12th-tier EP cap at **195,312,500** from the existing `numericRulePack`; no silent retuning.
- Treat tier/sub-tier names as display projections of continuous values; do not claim a lossy EP → label → EP cycle is reversible unless the continuous source is retained.
- Preserve current floor/ceiling/inclusive-boundary semantics by golden differential tests.

### P0 — Attributes, aptitude and deterministic growth

- Unify base attributes, derived attributes, aptitude grades, growth factors and experience conversion behind versioned pure functions.
- Preserve existing aptitude grading and growth coefficients unless source audit reveals a specific defect.
- Separate permanent base attributes, temporary buffs/debuffs, equipment projections and calculated combat values.
- Define provenance for each numeric output: source fields, rule pack version, input entity versions, evaluator reference and rounding/precision policy.

### P1 — Profession, life cycle and combat mapping

- Preserve the distinction between cultivation/practice professions and life professions (for example alchemist / formation practitioner vs financial analyst / lawyer / politician / grower). The profession template should remain compatible with different world backgrounds; do not hard-code a single genre.
- Review lifespan/age and derived stat formulas as pure deterministic functions; do not change their meaning without a specific approved compatibility decision.
- Bind combat-facing derived values to existing combat calculators without rewriting combat resolution or the player/NPC dispatch path.

### P1 — Save/replay compatibility

- Old saves must preserve raw continuous EP and all source numeric fields needed to recalculate projections.
- Any migration must be additive, versioned, idempotent, rollback-safe and covered by old-save fixtures.
- New rule-pack versions must be recorded so old replays can use old formulas; do not replay historical commands under silently changed formulas.

### P1 — Domain and world-generated profession extensibility

- Preserve initial-world profession selection and genre skinning.
- Document the later world-runtime template contract for emergent profession creation: demand/supply, identity, required skill/qualification, methods/manuals, schools/training courses, vacancies and lifecycle. This is not permission to generate the full emergent profession system in V20.66 if the roadmap schedules it later.
- Keep practice professions vs life professions explicit.
- Preserve all current world-background restrictions and dual-mode safety rules. In particular, do not introduce forbidden creature/spirit/occult/body-transformation themes or prohibited phrase templates listed in the roadmap. These are content constraints, not numeric formulas.

## Test and acceptance matrix

- Every formula: boundary, threshold-1/threshold/threshold+1, zero, negative, fractional, very large, NaN, +Infinity, -Infinity and invalid type inputs.
- Property/differential: compare candidate outputs against baseline golden vectors, including rounding and clamping.
- EP 12th-tier cap: exact 195,312,500 and adjacent values.
- Aptitude grade transitions and growth coefficient boundaries.
- Derived stats from base attributes vs temporary modifiers vs equipment.
- Lifespan/age transitions and any combat-facing mapping.
- Old-save import/migration, no loss of raw EP, idempotent second migration, rollback after injected failure.
- Replays pinned to the historical rule version.
- Re-run all 118 current `test:*` scripts and protected mechanism hashes.

## Protected boundaries

- No changes to current dual-mode behavior, AI dispatch, interaction flow, UI, launcher or story handling.
- No changes to combat round resolution or payroll/relationship/inventory ownership rules. Numerical extraction must preserve existing outputs.
- No AI-generated values written directly into authoritative Stores.
- No Vite investigation as a blocker.

## Deliverables

A V20.66 candidate ZIP, baseline audit, formula inventory, golden vectors, differential results, migration tests, protected hashes, final acceptance report and next roadmap-aligned plan. If full build/browser/Windows checks remain unavailable, mark them unverified instead of blocking unrelated numeric work or claiming success.
