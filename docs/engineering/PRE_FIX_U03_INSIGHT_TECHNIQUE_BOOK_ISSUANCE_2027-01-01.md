# PRE-FIX-U03 — Insight technique book issuance and dual-skill mode

- Status: implementation complete; targeted domain regression suite PASS; full application CI typecheck/build pending.
- Requirement coverage: PRE-R02, PRE-R04, PRE-R05, PRE-R06, PRE-R15.
- Issues addressed: PRE72-008 (closed), PRE72-002 (dual insight mode sub-defect corrected), PRE72-009 (skill generation sub-defect corrected; explicit NPC library/round-flow E2E remains in U10).
- Parent baseline: immutable candidate commit `d6d44b579aa9b3a27b8425ba5623d1a3aff2fbcd6c192e960c1d8fdfb13a7c4e`.
- Remediation branch: `audit/pre-v20.72-final-remediation-20270101`.

## Baseline defect

Insight previously created the canonical technique definition and added the learned AbilityRecord to the character's skills, but it did not create the corresponding physical technique book in the learner's personal inventory. In addition, the CharacterScreen exposed auxiliary technique effect-kind selection but no effect-mode selector for dual-cultivation auxiliary/secret-art insight, so these branches defaulted to state mode and could not produce active/passive dual skills through insight.

## Change

1. Added `planGrantCreatedItemToCharacter` to the existing item transaction domain. It grants a new item to either the protagonist's main inventory or a specific NPC personal inventory; checks stable identity, target life status, item ownership uniqueness, same-ID payload conflicts and final ownership invariants.
2. Added `grantCreatedItemToCharacter` service operation using the existing item transaction command boundary and authoritative readback.
3. Both direct insight and NPC world-tick insight now issue one free `buildTechniqueDefinitionBook` item referencing the exact canonical definition/version that was just created. The item ID is deterministic for character + ability + definition version, and the item carries an insight provenance record. A failure to issue/read back the book fails the enclosing insight/world transaction rather than leaving an unpaired skill.
4. Female NPC insight now has an explicit “双修技能效果模式” selector for auxiliary dual-cultivation and dual secret-art branches: state, active, or passive. The main dual-marked cultivation method remains state-only. Existing female-only/female-NPC eligibility and dual-scene scope are preserved; no male/protagonist dual path is exposed.
5. Dual skills remain dual-scene-only and are not inserted into the combat skill bar. They are consumed by the existing per-participant dual-cultivation selector; this preserves the original scene isolation rules.

## Tests

- `npm run test:v552-insight-technique-book-issuance` — PASS.
- `npm run test:v397-insight-technique-library` — PASS.
- `npm run test:v398-book-technique-library` — PASS.
- The new V552 test covers mode validation for auxiliary/secret-art dual branches, deterministic numeric dual multiplier, canonical book construction, protagonist/NPC inventory destination, idempotent repeat, conflicting ID payload, duplicate ownership and deceased target rejection.
- First repository-wide typecheck on the remediation branch exposed a real integration defect: `abilityService.ts` called the nonexistent `buildTechniqueDefinitionBook` instead of the exported `buildBookTechniqueDefinition`. Corrected as PRE-FIX-U03/V554 and added a V552 source regression guard. The first correction revealed a second type-contract distinction: `buildBookTechniqueDefinition` creates a canonical `TechniqueDefinitionRecord`, while `buildTechniqueDefinitionBook` in `techniqueLibraryRules` creates the physical owned-book `Item`. The service now uses the latter for inventory issuance and retains the former only for canonical definition generation. The next full CI run must confirm the entire project typecheck/build and E2E suite.

## Protected behavior

- No character identity or relationship authority changes.
- No dual-mode entrance or normal erotic-scene progression changes.
- Main dual-marked cultivation remains pure-state and is never given a combat/dual skill slot.
- Dual auxiliary/secret-art active/passive skills are only exposed for eligible female NPCs and remain scene-local.
- Female-only books can be owned but use/learning remains subject to existing female-only eligibility checks.
- No content policy or absolute content prohibition was relaxed.

## Remaining verification

- Production browser E2E must prove insight completion → book appears in that exact character's inventory → save/reload readback.
- Multi-female dual-cultivation E2E must prove each participant's learned active/passive/state skills are visible and selectable in the existing round dialog, with effects applied only to the male protagonist.


## PRE-FIX-U03/V554 — typecheck-discovered integration correction

- Corrected the insight issuance path to call `buildTechniqueDefinitionBook` from `techniqueLibraryRules`, which constructs the owned-book `Item` from an exact active definition version. Kept `buildBookTechniqueDefinition` for its separate role of creating a canonical `TechniqueDefinitionRecord`.
- Added a regression assertion to V552 so the wrong factory/type contract cannot recur.
- This was a genuine full-project TypeScript error found by the newly enabled remediation CI, not a speculative refactor.
- Full typecheck/build and browser acceptance are still pending on the next CI run.
