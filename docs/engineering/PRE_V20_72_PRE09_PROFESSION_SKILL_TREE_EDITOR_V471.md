# PRE-09/V471 — Browser Profession Skill-Tree Editor

## Unit identity

- Unit: `PRE-09/V471`
- Parent: `5216a9f2d9d27edc2d343334a0a1114f86b997dac66eeb5335097a83f290c94f`
- Branch: `feature/pre-01-02-technique-progression`
- Scope: make the Profession Definition skill-tree data graph editable through the browser profession library.

## Delivered

1. Adds typed skill-node draft editing to `ProfessionDefinitionLibraryPanel`: add, remove and update nodes; set skill subcategory, minimum skill rank, core/supporting role and prerequisite-node links.
2. A profession's career track chooses its only legal underlying Ability category:
   - Life profession → `life_profession`.
   - Cultivation profession → `cultivation_profession`.
3. Available subcategories and rank options are sourced from the existing `ABILITY_CATEGORY_CATALOG`, including its existing per-category maximum skill rank. The 5-grade life career ladder and 12-grade cultivation career ladder remain distinct from Ability skill rank.
4. Each save writes a new immutable profession-definition version through the existing WorldStore authoritative update command. The UI does not create a Character skill, grant mastery, or rewrite an existing live `Profession` employment contract.
5. Node removal also removes incoming prerequisite links from remaining draft nodes; remaining cycles, invalid IDs, mismatched Ability categories and references are rejected by the existing profession-definition domain validator.

## Protected boundaries

- This does not change existing Ability category rank caps, skill acquisition, practice, mastery, profession hire/termination, faction academy, organization job grades, or Character identity.
- No mode-specific skill tree, duplicate relationship source, or separate story/erotic character state is introduced.
- Profession templates remain templates; editing a graph cannot activate a profession, award a qualification, create employment, or grant exclusive abilities.
- Global content validation continues to run when the new definition version is committed.

## Verification

- Adds `test:v471-profession-skill-tree-editor` and the feature Actions step.
- Static UI contract checks cover the track→Ability category binding, catalog-sourced max rank, prerequisite edges, add/remove/update handlers and versioned persistence call.
- Strict TypeScript, production build and the inherited PRE regression suite continue to run in the same feature workflow.
- This is one PRE-09 unit, not PRE-09 completion or PRE-stage acceptance.


## V472 extension — qualification and profession resource links

The versioned editor now manages the profession's qualification IDs, entry-required qualification IDs, entry-required skill nodes, prerequisite profession IDs, minimum aptitude/cultivation thresholds, tool/facility/course/book/job-profile references. The definition validator remains responsible for ID shape, duplicate references, track/rank bounds and entry-reference containment. These are references in the profession template: this unit does not issue a qualification, create a course, grant a facility/tool, create a job opening or award a skill.
