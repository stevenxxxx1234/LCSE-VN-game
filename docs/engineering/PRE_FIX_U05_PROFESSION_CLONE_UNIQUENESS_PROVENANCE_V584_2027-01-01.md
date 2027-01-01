# PRE-FIX-U05 / V584 — Profession clone uniqueness and provenance integrity

- Owner: U05 / PRE-R12; discovered during multi-template AI completion review.
- Reproduced semantic defect: both manual template cloning and AI proposal building replaced the source template's locked uniqueness policy with `repeatable`, and AI/manual clone provenance recorded the new candidate ID instead of the source template ID. This could silently relax world-unique/protagonist-only rules and destroy lineage.
- Corrected fail-closed policy: reference-only templates cannot be cloned; templates with non-repeatable uniqueness cannot be cloned by this path because their unique ability bindings require a human-authored remapping. The system refuses rather than weakening the rule.
- Repeatable templates preserve their exact uniqueness policy and non-unique ability-definition bindings. Manual and AI proposal provenance now point to the exact source template ID.
- Added V584 domain tests for preserved metadata/bindings, source provenance, and rejection of non-repeatable/reference templates. Added the test to the aggregate suite.
- This is a semantic safety fix, not a feature expansion. Multi-template generation will select only eligible repeatable templates and preserve each template's gender/category/track rules.
- Full typecheck/build/regression/browser workflow remains pending.
