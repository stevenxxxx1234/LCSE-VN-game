# NEXT ROUND PLAN — V20.68.1

## Sole baseline

`VN-Simulator-V20.68.0-Combat-Snapshot-Readback-Candidate.zip`

Re-run all V20.68 acceptance tests and protected hashes before edits. Do not branch from V20.67 or older packages.

## Roadmap completion gate: finish the V20.68 combat phase

V20.68.0 established detached participant snapshots and two-sided readback only. The roadmap's full deterministic combat kernel remains incomplete. V20.68.1 must continue the same phase rather than prematurely advancing to V20.69.

## Required audit before coding

1. Trace every `executeCombatRound` and legacy `executeCombatBasicAttack` caller; preserve the active UI's basic-physical behavior until the ability executor is fully tested.
2. Re-read `COMBAT_RULES_DESIGN_V20.25.0.md`, `combatAbilityRules.ts`, `abilityService.ts`, `abilityCatalog.ts`, `abilityRules.ts`, `combatRoundRules.ts`, `combatCalculator.ts`, `combatService.ts`, `authoritativeMutation.ts`, turn snapshot/journal/recovery and V20.66 formula inventory.
3. Define the battle mode as an explicit domain fact: friendly sparring vs lethal combat. Do not infer it from relationship labels or narrative wording.
4. Define battle-skill authority as a distinct 12-tier progression; do not reuse cultivation EP or ability tier as if they were the same measure.
5. Define the five mastery realms for martial techniques, heart methods and combat methods without conflating ability quality (1–5), ability tier (existing category-specific rank), and training proficiency.
6. Establish golden fixtures for every rule before connecting new fields to existing combat output.

## Work packages

### P0 — Ability-driven combat action contract

- Command contains stable commandId, battle/session ID, turn index, actor/target CharacterIds, AbilityId, defender action/stance and expected versions.
- Revalidate ownership/learning, ability profile, channel, prerequisites, resource, cooldown, slot/usage conditions and target scope inside the authoritative mutation.
- AI may propose intent only; the domain executor owns hit, damage, effect, defeat and reward.
- Preserve unresolved/unknown channel fail-closed behavior.

### P0 — Full deterministic combat channel execution

- Physical, elemental energy, pure energy, mental, hybrid and utility actions each receive dedicated positive and negative golden tests.
- Reuse V20.66 numeric projections; add no duplicate coefficient engine.
- Elemental resistance/counter rules must be versioned by world RulePack; no universal hard-coded cycle.
- Hybrid ratios must be finite, nonnegative and sum exactly to 1 under a documented tolerance/normalization rule; otherwise reject.
- Add formal status effect stacking, duration, cleanse, control, healing, shield and movement policies only when backed by explicit effect contracts.

### P1 — Battle skill and five-realm mastery

- Define battle-skill 12-tier EP thresholds, caps and display projection separately from cultivation progression.
- Combat strength projection may compare battle-skill tier with cultivation tier, but must not mutate either source attribute.
- Sparring and lethal combat use separate growth coefficients and safety rules.
- Opponent difficulty uses authoritative combat power and opponent battle-skill tier; closeness is a bounded, symmetric multiplier. Repeatedly farming a weak target must approach zero growth; self-target and invalid/deceased targets are rejected.
- Sparring grants mutual, capped growth based on both participants' effective difficulty; lethal combat growth is awarded only for a valid completed encounter and cannot be farmed through repeated command replay.
- Five mastery realms use their own progression state; aptitude/enlightenment and real training/usage contribute through deterministic, capped rules.
- Add old-save fixtures, additive migration only if necessary, idempotent migration and rollback tests before writing new persistent fields.

### P1 — Battle lifecycle and transaction completeness

- Initiative/order, escape, simultaneous defeat/draw, victory/reward and terminal session states.
- One command transaction includes both combatants, resources, effects, battle session, progression, rewards and journal evidence.
- Independent readback verifies all fields; retry/idempotency prevents duplicate damage, growth or rewards.
- Battle interruption/resume and rollback recovery fixtures.

## Explicit non-goals

- No monster/animal combat.
- No dual-mode, relationship authority, story/adjudication, payroll, NPC scheduler, item lifecycle or broad actionHandler rewrite.
- No AI-authored authoritative combat results.
- No advance to V20.69 until V20.68 acceptance matrix is actually complete.
