# Dual-mode, shared-character and global-content protection contract

Status: immutable project constraint. This document summarizes the user's highest-priority 双模式完整规则 and the game-wide prohibitions. It does not authorize a redesign of existing mode flow.

## 1. Two interaction modes, one world and one relationship authority

- Story mode and intimacy/情爱 mode are distinct interaction types with their own entry conditions, scene rules, narrative constraints and validation.
- They are not separate games, separate character populations or separate relationship databases.
- Both modes operate on the same authoritative Character identity, current character state, relationship types, relationship values, relationship history, inventory, abilities, faction identity and world timeline.
- A mode switch is explicit and follows the existing entry/exit and interaction flow. An AI model or generated narrative cannot silently switch the current mode.
- Do not fork or duplicate Character, affinity, relationship, social-link or history stores to implement mode-specific behavior.
- The current left-side shortcuts, interaction panel, scene generation, scene progression, save/history behavior and relationship write path are protected. Modify only a proven defect or a specifically numbered requirement, after mapping the entire call path and adding frozen regression tests.
- Narrative text can describe a proposed change, but only the existing authoritative relationship/character transaction may commit it. The UI must read back the same shared state.

## 2. Shared content restrictions

The highest-priority content exclusions apply across the entire game, not merely one prompt or one visible story field:

- NPCs, player characters, names, profiles, descriptions, dialogue, scene text, memories, events, locations, factions, professions, abilities, techniques, books, items, equipment, materials, shops, markets, production, resources, maps, generated templates and world simulation.
- AI-generated content, deterministic generation, manual editor input, imported data, legacy migration, NPC autonomous behavior, world-tick events, persisted readback and UI projections must use the same global policy.
- Do not create a second weaker filter for a new feature. A new generation or import path must pass the shared authoritative validator before persistence.

Hard exclusions include:
- Animals, beasts, monsters, beast races, animal-like/inhuman beings, animal-derived materials or products, animal husbandry, animal farming, animal mounts and animal-based food supply.
- Demonic/ghost/spirit/mediumship/possession/occult or supernatural-horror themes, Cthulhu-style content, corpse/necromancy/parasite/gu-like content, graphic gore, bodily waste, repulsive or shock-value material.
- Human transformation, gender/sex transformation, beast bloodlines or beast constitutions.
- The exact compound term “阴阳”, and the deprecated location term “道路”; use “街道” for the applicable map/location concept.
- Food/cooking/chef systems, hunger, mandatory eating, thirst, fatigue and stamina/energy recovery needs.

Allowed exceptions remain narrow and do not create a food economy:
- Non-animal-source soda, beverages/alcohol and fruits may exist as ordinary items or scene props, but have no numerical effect.
- Permitted material categories remain non-animal: metals, ores, fibers, cotton, synthetic fabric, plants, flowers and other explicitly allowed non-animal resources.

The code's character-level animal-character exclusion is intentionally strict. Do not weaken it by replacing a global rule with a short list of phrases.

## 3. Female description and female-only rules

- Female-description language/metaphor restrictions apply in both modes, using the female-context validator and the names of actual female participants.
- A female-only non-dual ability/item is a separate category from a dual-cultivation ability.
- Every dual-cultivation technique must be female-NPC-only and scene-scoped. It cannot become an enemy attack, combat skill, solo passive bonus, ordinary movement/defense bonus or general character-wide effect.
- A female-only non-dual technique may retain its ordinary intended combat/non-combat category, but it cannot become a dual-scene technique merely because it is female-only.
- Gender eligibility must be checked at authoritative learn/equip/use/practice/consume/transaction entry points. Hiding a UI option alone is insufficient.
- Ownership and use rights are separate decisions: an ineligible character's inability to use an item does not automatically imply that the character cannot own or trade it, unless the existing domain rule explicitly says so.

## 4. Validation and persistence boundary

Required path:

AI/manual/import candidate
→ schema normalization
→ global content-policy validation
→ mode-specific validation
→ female-context validation where applicable
→ deterministic domain eligibility
→ permission/transaction
→ authoritative write
→ readback
→ event/history and UI projection.

- A failed or unresolved content check rejects the candidate; it must not silently persist a sanitized fragment that changes meaning.
- A bounded repair may retry only the identified field while preserving compliant fields and sentence boundaries.
- Unknown, unsupported or conflicting content is rejected or returned as an explicit non-success status; never downgrade the hard rule to a soft preference.
- Persisted legacy content is audited and repaired only through an explicit migration with backup/rollback; do not delete valid historical facts or rewrite unrelated scenes.

## 5. Current R1 implementation map

- domain/worldContentPolicy.ts: global prohibited terms/characters, prompt and structured payload validation.
- services/dualModeValidator.ts: separate story/intimacy text validation and female-context description checks.
- services/actionHandler.ts: existing mode-aware prompt/validation/transaction path; preserve it.
- components/GameScreen.tsx: existing entry/interaction presentation; preserve it.
- stores/useCharacterStore.ts and relationship/domain services: one shared character and relationship authority; do not fork.
- domain/equipmentRules.ts and domain/itemTransaction.ts: existing specialized equipment restrictions; a generic female-only policy is still a separate PRE-05 gap.

The selective R1 patchset adds missing global terms and corrects one visible old-road label, but it does not claim that every PRE-05 female-only item/ability access path is complete. See the requirement matrix.

## 6. Change-control checklist

Before any change touching these rules:
1. Identify all existing callers and authoritative stores.
2. State the exact user requirement and intended outcome.
3. Prove no mode switch, relationship split, Character duplication, narrative authority leak or new content loophole is introduced.
4. Add tests for both modes, shared relationship reads/writes, female context, all prohibited content categories, imports, NPC autonomy and persisted readback.
5. Verify old saves and existing scene shortcuts.
6. If the full call path cannot be verified, leave the protected code unchanged and record the gap instead of making a speculative refactor.
