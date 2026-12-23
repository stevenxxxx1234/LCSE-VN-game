# NEXT ROUND PLAN — V20.68.2

## Sole baseline
`VN-Simulator-V20.68.1-Combat-Ability-Channel-Executor-Candidate.zip`

## Roadmap position
Continue V20.68 deterministic human-vs-human combat. Do not advance to V20.69 until the V20.68 acceptance matrix is actually implemented and verified.

## Mandatory pre-edit audit
1. Re-run V20.68.1 tests and all 30 protected hashes; investigate any regression first.
2. Trace `useAbility`, `setCombatSkillSlot`, `normalizedSkills`, `executeAuthoritativeMutation`, paired combat session replay and `TurnTransaction` snapshots.
3. Establish actor-owned AbilityId, target CharacterId, commandId, battle/session ID, turn, current game time, current skill energy, ability slot, cooldown and character version as explicit command inputs/evidence.
4. Establish golden fixtures for successful skill use, wrong owner, unlearned ability, wrong category/slot, insufficient energy, cooldown, stale state, invalid channel and replay.

## Work packages

### P0 — Authoritative ability combat command
- Add a distinct command path or safely extend `executeCombatRound` with optional abilityId; preserve the existing no-ability basic-physical behavior exactly.
- Inside one `executeAuthoritativeMutation`, re-resolve actor/target, ability ownership, slot, prerequisites, resource and cooldown; do not trust UI snapshots.
- Deduct skill energy, update uses/lastUsedAtHours, resolve ability channel, update defender resources/session and verify both participants plus actor skill/resource state by independent readback.
- One commandId must prevent duplicate damage, duplicate energy deduction and duplicate use count.
- Do not call `useAbility` as a nested independent command; the combat action and cost must be one atomic mutation.

### P1 — Channel policy completion
- Preserve current V20.66 damage coefficients.
- Decide and version elemental counter/resistance only with explicit RulePack fields and fixtures; no hard-coded universal elemental cycle.
- Add authoring-time hybrid ratio validation; retain fail-closed behavior for legacy hybrid definitions without ratios.
- Define effect contracts for utility abilities before adding movement, healing, shields, control, cleanse or status stacking.

### P1 — Progression design with fixture-first migration
- Define battle-skill 12-tier thresholds and growth separately from cultivation EP.
- Define five mastery realms separately from ability tier/quality/proficiency.
- Formalize sparring vs lethal mode as explicit domain state, not relationship labels or narrative inference.
- Do not add persistent fields until old-save fixtures, idempotent migration and rollback tests exist.

## Non-goals
- No monster/animal combat.
- No dual-mode, relationship authority, story/adjudication, payroll, NPC scheduler, item lifecycle or broad actionHandler rewrite.
- No AI-authored authoritative damage/outcome.
