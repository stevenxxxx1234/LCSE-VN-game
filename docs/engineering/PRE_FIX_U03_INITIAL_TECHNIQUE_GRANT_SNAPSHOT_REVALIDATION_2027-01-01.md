# PRE-FIX-U03 / V573-S — Revalidate the full immutable definition snapshot

- Owner: PRE-FIX-U03/V573 hardening.
- Finding: checking only the definition ID/version at commit time could miss an illicit same-version metadata mutation between selection and authoritative commit.
- Repair: compare the full selected canonical definition snapshot against the current library row with `resolveAndValidateTechniqueDefinitionReference(currentRows, definition)`, then recheck active status, record validity and supported category. This is the correct strict-snapshot use; the resulting runtime AbilityRecord still uses the separate runtime ability-reference validator.
- No gameplay progression, content, gender or dual-mode rules changed.
- Regression V573 now asserts full snapshot revalidation.
