# NEXT ROUND PLAN — V20.68.0

## Sole baseline

`VN-Simulator-V20.67.0-Item-Equipment-Ability-Crafting-Hardening-Candidate.zip`

Before editing, re-read V20.67.0 acceptance, item/ability authority matrix, protected hashes, full test results and all four game LCSE design references. Do not branch from V20.66.0 or older versions.

## Roadmap stage

**V20.68.0 — Deterministic Human-vs-Human Combat Kernel Integration.** This is the next planned stage; do not redesign combat semantics or add monster/animal combat loops.

## Mandatory pre-edit gate

1. Re-run the V20.67 targeted tests and all protected hashes; inspect any regression before changing code.
2. Trace the existing human-vs-human battle path from player/NPC action proposal through target validation, combat round rules, combat service, resource/attribute projection, transaction, event journal, readback and story text.
3. Re-read `COMBAT_RULES_DESIGN_V20.25.0.md`, `domain/combatRoundRules.ts`, `services/combatService.ts`, `services/combatCalculator.ts`, ability use/skill resource rules and the V20.66 numeric formula inventory.
4. Identify exact authority for combatant identity, current stats, equipment, learned abilities, cooldown/resources, battle state, round order, damage, incapacitation/death and result history.
5. Establish golden fixtures from the existing combat behavior before any refactor. Do not change balance, round ordering, targeting, damage semantics or story flow unless a documented defect is proven and separately scoped.

## Work packages

### P0 — Combat authority and deterministic rule crosswalk

- Separate combat input snapshot, deterministic rule evaluation and presentation projection.
- Reuse V20.66 numeric rules; do not introduce duplicate stat formulas.
- Preserve human-vs-human constraints and existing combat round semantics.
- Ensure AI may propose intent/target/action but cannot authoritatively decide damage or outcome.

### P1 — LCSE Shadow integration, only when complete

- Map combatant P_id, P_exec, P_task, relation/target constraints, evidence scope and result correspondence.
- Keep UNKNOWN and CONFLICT fail-closed.
- Register no operation until identity, authority, transaction, event and readback contracts are complete.
- Shadow evaluation must not write to production Stores.

### P2 — Regression and evidence

- Golden differential against existing combat rules.
- Stale entity/world version, invalid target, resource exhaustion, cooldown, simultaneous defeat, transaction rollback and retry/idempotency tests.
- Verify equipment and ability projections still feed combat through existing authoritative data.
- Preserve dual-mode and shared relationship/story data unchanged.

## Explicit non-goals

- No monster/animal combat.
- No changes to dual-mode dispatch, relationship authority, payroll, NPC scheduler, item lifecycle or save schema.
- No broad rewrite of `actionHandler.ts`.
- No AI-authored authoritative combat result.
