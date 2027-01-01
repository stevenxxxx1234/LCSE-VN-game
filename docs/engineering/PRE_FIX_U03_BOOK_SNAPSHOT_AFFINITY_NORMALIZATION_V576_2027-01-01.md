# PRE-FIX-U03 / V576 — Normalize empty elemental affinity in strict book snapshot validation

- Owner: PRE-FIX-U03, follow-up to V574.
- Evidence: CI run 53068398356 passed the earlier insight-book path and PRE-11 progressed into NPC book study, then failed at assertCanonicalTechniqueBookReference with TECHNIQUE_DEFINITION_REFERENCE_SNAPSHOT_MISMATCH:elementalAffinity.
- Root cause: resolveBookAbility intentionally returns an empty elementalAffinity array when the optional field is absent, while a valid canonical definition may omit the field. The strict book-snapshot validator compared [] and undefined literally.
- Repair: normalize both the resolved book snapshot and canonical definition to elementalAffinity || [] for this field only. Non-empty affinity values and every other immutable snapshot field remain strictly checked.
- Regression: V552 now constructs a canonical definition, builds its physical book, resolves the book, and validates the full snapshot. The V552 test is included in aggregate npm test; PRE-11 cruise covers NPC book study in real world ticks.
- No combat, affinity eligibility, learning, dual-mode, or book ownership rules were relaxed.
- Acceptance: full CI and browser/save-load tests remain pending.
