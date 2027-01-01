# PRE-FIX-U03 / V583 — Character-scoped dual-cultivation skill-library browser proof

- Canonical owner: U03 / PRE-R09; extends existing V537 dialog UI and V542 two-participant dispatch E2E. No second skill store is introduced.
- Existing code projects each character's authoritative `skills` into CharacterScreen SkillPanel and marks dual-only skills as “仅双修场景可用”; the dedicated dialog selects abilities from each participant's own Character record.
- Adds a real Chromium check that opens actual CharacterScreen separately for each of two eligible female NPCs and verifies each sees her own main-heart/auxiliary dual-cultivation abilities while the other NPC's abilities are absent. A male NPC control verifies female-only dual skills do not leak into his character panel.
- V537 verifies the real dialog UI; V542 verifies a two-female scene through production dispatch, world advance, authoritative settlement, exact per-participant selected ability IDs and archive reload. V583 closes the remaining character-panel discoverability proof.
- Full workflow remains the acceptance gate; the issue must not be marked closed until the new browser test and all protected-system tests pass.


## V592 follow-up: execute the existing character-skill browser acceptance in the release workflow

- The existing browser script `tests/browser/prestage-dual-cultivation-character-skill-library.mjs` was present but not wired into the remediation acceptance workflow or package scripts.
- V592 adds the package script `test:browser:prestage-dual-cultivation-character-skill-library` and executes the browser test after the ordinary story-playability E2E.
- The test mounts the actual CharacterScreen per-character skill panel for two eligible female NPCs and a male control, verifies each female NPC sees only her own learned dual-cultivation heart/auxiliary skills, and verifies the male control does not inherit either female NPC's skills.
- V592 does not alter character or relationship authority, Story/Erotic mode routing, the dual-scene participant rules, or settlement behavior.
- CI execution is pending; PRE72-009 remains open until the current remediation workflow passes this browser step and the existing V537/V542 scene/dispatch/archive checks.
