# PRE-05/R1 — Female-only eligibility coverage audit

## Current authoritative use gates
- `domain/femaleOnlyRules.ts` defines strict explicit marker semantics: only `femaleOnly === true` is restricted; an old save with no marker retains its previous unrestricted behavior.
- `validateFemaleOnlyItemUse` is the shared gender eligibility rule.
- `domain/equipmentRules.ts` calls that rule from equip validation; `domain/itemTransaction.ts` carries the validation through `planEquipItem`, and `services/itemTransactionService.ts` is the transactional write path.
- Female-only ability learning/use remains independent under `domain/abilityRules.ts` and `services/abilityService.ts`; dual-only ability restrictions remain narrower and require the existing female-NPC dual flags.
- V411/V335 cover male equip rejection, female eligibility, legacy missing-marker compatibility, invalid marker fail-closed behavior, transfer preserving the marker, and the ability technique runtime gate.

## Ownership is not use
Transfer, gifting, trade/sale and ownership changes deliberately do not use the gender eligibility gate; moving ownership does not delete or relax the `femaleOnly` marker. This is a separate ownership authority, not a use-right transfer.

## No invented consumable action
The current inventory UI's consumable “使用” button is disabled and the repository has no generic item consumption execution service. Consequently there is no implemented consumable-use mutation path to test for female eligibility. This unit does not invent a potion/consumable behavior solely to complete an audit checklist. Any future executable item-use API must call the same `validateFemaleOnlyItemUse` rule before side effects.

## Status
The supported equip and ability-use paths have existing authoritative gates and regression tests. General consumable use remains an unimplemented gameplay feature (not a hidden, currently callable bypass). PRE-05 therefore remains partially implemented at the feature-scope level; no broader item ownership restrictions are introduced.

## PRE-05/R2 — Explicit female-only equipment-slot invariant (user clarification, 2026-12-29)

This section records a non-negotiable existing-gameplay constraint supplied by the project owner. It supplements this audit; it does not authorize changing the current dual-mode rules, character model, item ownership rules, or the existing female-NPC eligibility conditions.

### Required behavior

1. Female-only scope includes all dual-cultivation techniques/skills and their scene-specific interaction abilities, plus female-only items/equipment. A non-female character must not learn/use/equip/interact with them and must not be offered the corresponding interaction option. A disabled option is not an adequate substitute where the option itself must not exist.
2. `情爱内衣` and `情爱丝袜` are separate female-only equipment slots. The slots themselves—not merely the items placed in them—must be absent from every non-eligible character's equipment presentation and character-specific equipment state. In particular, male characters and a non-female protagonist must never receive either slot or its interaction entry.
3. Preserve the repository's current narrower eligibility contract unless a separate, explicit game-design decision authorizes a change: the existing UI exposes these two slots only for female NPCs (never the protagonist); actual equip additionally requires charm >= 70. The slot is visible but the equip action is disabled below that charm threshold. Do not silently broaden this to a female protagonist or remove the charm threshold.
4. The restriction is about use/equip/interaction eligibility, not item ownership. Existing transfer, gifting, trade and sale semantics remain separate; moving an item must not erase or relax its `femaleOnly` marker.
5. The same character identity and unified relationship system remain authoritative across the two game modes. This PRE-05 rule must not split characters or relationship records.

### Current source evidence checked against the live feature branch

- `components/CharacterScreen.tsx`: `canWearEroticAttire = !isProtagonist && isFemaleSex(character.gender)`; both `LINGERIE` and `STOCKINGS` are conditionally rendered only under this predicate. The slot controls remain visible for an eligible female NPC below the charm threshold but are disabled, preserving the existing distinction between slot visibility and equip qualification.
- `domain/equipmentRules.ts`: `canCharacterUseEroticAttireSlots` rejects these slots unless the target has a stable character ID, is not the protagonist, is female, and has finite charm >= 70. `validateEquipRequest` also applies the shared female-only item gate.
- `domain/itemTransaction.ts`: `planEquipItem` applies the same slot eligibility check before locating/removing the item from the character's bag, then applies `validateFemaleOnlyItemUse` before changing equipment. Failed plans preserve the source state.
- `domain/femaleOnlyRules.ts`: only the explicit boolean `femaleOnly === true` activates the item restriction; legacy records without the marker retain their previous semantics. Malformed explicit markers are rejected by inventory normalization.
- `domain/abilityRules.ts` and `services/abilityService.ts`: learning and dual-cultivation access checks enforce female-only/female-NPC-only flags; dual-cultivation abilities are treated as female-only and female-NPC-only. Generic direct use of dual-cultivation abilities requires the dedicated dual-scene context.
- `components/InventoryScreen.tsx`: the equipment picker is opened from the character equipment slot control and filters by the selected slot's item type. It does not independently create a lingerie/stockings slot.

### Important remaining verification gap — do not mark PRE-05 closed yet

The UI and normal equip planner enforce the existing eligibility contract, but the generic type `Character.equipment: Partial<Record<EquipmentSlot, Item | null>>` can represent every enum slot for every character. The inspected `useCharacterStore.sanitizeAndCalculateStats` path sanitizes equipment entries but does not visibly reject or normalize `LINGERIE`/`STOCKINGS` keys based on character identity/gender/protagonist status. The SaveBundle/restore/import/runtime-snapshot paths therefore still require a targeted end-to-end audit for an invalid or legacy payload that already contains one of these keys. The current V411 test covers item-use/equip eligibility and transfer-marker preservation, but does not prove that forbidden slot keys are absent after hydration, import, undo, save/restore, or character-store readback.

PRE-05 closure must add evidence (and only then code if a real bypass is confirmed) for:
- female NPC with charm >= 70: both slots exist; eligible item can be equipped;
- female NPC below 70: slots remain visible as designed, but equip is rejected without mutation;
- male NPC and non-female protagonist: neither slot is rendered, offered, nor retained in canonical character equipment state;
- a crafted/legacy SaveBundle, runtime snapshot, import, undo/readback, or direct character update cannot inject either forbidden slot into a non-eligible character;
- female-only item/ability gates cover all actual learning/use/scene-option entry points, while transfer/trade/sale and legacy-marker compatibility remain unchanged;
- existing dual-mode, character identity, unified relationship, equipment ownership, and content-policy regression suites remain green.

Do not implement a broad equipment schema rewrite or delete any equipped item as a shortcut. If a forbidden persisted slot is found, first trace its source and define a lossless, transaction-safe rejection or migration that preserves item ownership and save compatibility. This requirement is now part of PRE-05 acceptance and must be carried into the live PRE crosswalk when the unit is closed.
