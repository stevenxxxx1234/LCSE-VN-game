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
