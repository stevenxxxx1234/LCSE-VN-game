# PRE-FIX-U05 / V564 — Female-only profession authoring and one-click completion UI

- Added a female-only eligibility checkbox to the generic template creation form. It affects only the new profession definition's femaleOnly/templateClass/entryRequirements.genderEligibility; it does not mutate the existing female panel or profession category.
- Single and batch template duplication both propagate the same deterministic gender eligibility override and remap skill-node references.
- Added separate single-item and batch AI preview actions for ordinary completion; when female-only is enabled, the editor additionally exposes a distinct erotic text-completion path.
- Erotic completion requires a non-reference female-exclusive proposal template and a live, non-retired female-erotic-reference template. The reference template remains human-reviewed and cannot be an AI generation source.
- The AI route is transient text context. Career track/cap, skill tree, qualifications, salary, promotion, uniqueness and private-service rules remain cloned from the validated template; only displayName/description are AI generated.
- Generated proposals remain preview-only and are imported as proposed, not activated. No qualification, job, contract or relationship is created by generation/import.
- Added V564 source-level UI regression test and aggregate suite inclusion. Real browser interaction and full CI remain pending.
- V565 closes the implementation gap left by the first UI commit: the full component changes are now present in the branch, including the deterministic duplicate override, preview-only story/erotic route dispatch, reference-example binding, and one-item/batch actions. The preceding V564 commit had only updated the explanatory labels; V565 supplies the substantive component implementation.
