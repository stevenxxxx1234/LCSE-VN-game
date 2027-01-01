# PRE-FIX-U03 / V583 — Character-scoped dual-cultivation skill-library browser proof

- Canonical owner: U03 / PRE-R09; extends existing V537 dialog UI and V542 two-participant dispatch E2E. No second skill store is introduced.
- Existing code projects each character's authoritative `skills` into CharacterScreen SkillPanel and marks dual-only skills as “仅双修场景可用”; the dedicated dialog selects abilities from each participant's own Character record.
- Adds a real Chromium check that opens actual CharacterScreen separately for each of two eligible female NPCs and verifies each sees her own main-heart/auxiliary dual-cultivation abilities while the other NPC's abilities are absent. A male NPC control verifies female-only dual skills do not leak into his character panel.
- V537 verifies the real dialog UI; V542 verifies a two-female scene through production dispatch, world advance, authoritative settlement, exact per-participant selected ability IDs and archive reload. V583 closes the remaining character-panel discoverability proof.
- Full workflow remains the acceptance gate; the issue must not be marked closed until the new browser test and all protected-system tests pass.
