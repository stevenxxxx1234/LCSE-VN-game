# PRE-V20.72.0 / PRE-07 — V445 UnitCohort 只读联合画像筛选界面

## Requirement mapping

《VN Simulator V20.72.0—V20.80.0 阶段详细内容扩展》V20.77 military cohort requirements call for a UnitTemplate/UnitCohort model, a military roster selector with same-person multi-dimensional filtering, query counts, and visibility of equipment and supply state. V441 established the domain contracts and V443 established exact joint-profile selection; V445 wires that selector into the actual Faction screen.

## Implementation

- Adds `components/FactionUnitCohortPanel.tsx`, mounted within the existing Faction screen beside the MemberCohort panel.
- Reads the current faction's UnitCohort and its canonical active UnitTemplate. If the template is missing, belongs to another faction, or is inactive, the UI refuses to produce a result rather than guessing category or role from an ID.
- Exposes AND filters over gender, age, charm, cultivation rank, spirit rank, aptitude, combat attribute main/sub-tier, military rank, template category/role, equipment-set and supply status.
- Shows matched count, unprofiled count, selection-index completeness, and each validated joint-profile row's military rank, aptitude identity fields and equipment/supply state.
- Uses existing `selectUnitCohortIndividuals` and existing cohort validators. It does not calculate a match from marginal distributions.

## Authority and compatibility boundaries

V445 is a read-only query surface. It does not create a soldier Character, change UnitCohort counts, change TerritoryPopulation, assign military service or territorial affiliation, consume equipment/medicine, charge recruitment/training/maintenance costs, pay military salaries, change relationships, or introduce autonomous military actions. These operations must be implemented later as separately validated commands with concrete source stock, authority, event, transaction and readback.

No B-layer membership, C-layer Profession position, or A-layer territorial identity is inferred from being in a UnitCohort. Existing dual-mode, shared Character/relationship authority, combat and content prohibitions remain unchanged.

## Verification

- Adds `test:v445-unit-cohort-readonly-ui` source-guard checks for domain-selector usage, required filter/result dimensions, FactionScreen integration and read-only mutation boundary.
- Adds the V445 script as a standalone GitHub Actions gate. The workflow's full TypeScript check and production build compile the new component.
- This is a UI/query integration slice only; it does not accept all of PRE-07, all of PRE-V20.72.0, or V20.77.

## Status

`IMPLEMENTED / BLOCKING_CI_PENDING`.
