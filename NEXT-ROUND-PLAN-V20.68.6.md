# NEXT ROUND PLAN — V20.68.6 (Final V20.68 Closure)

## Schedule commitment
V20.68.5 is the first of the user's requested final two rounds. V20.68.6 is the second and must close the V20.68 acceptance matrix; after its acceptance, advance to V20.69 rather than iterating V20.68 indefinitely.

## Sole baseline
`VN-Simulator-V20.68.5-Combat-Session-Pair-Consistency-Candidate.zip`

## Mandatory pre-edit gate
1. Verify V20.68.5 ZIP SHA/CRC and rerun V321, V320, V319, V318, V316, V315, V225, V239 and targeted persistence/replay regressions.
2. Inspect V20.68.5 diff, acceptance and 28-path protected hash report. Do not repeat pair-consistency, draw-state, ability executor, ability UI or snapshot readback work.
3. Do not run Vite production build, Vite dependency troubleshooting or app-wide Vite/typecheck. This remains a permanent project constraint.
4. Re-read `COMBAT_RULES_DESIGN_V20.25.0.md`, V20.68 docs, the four LCSE design documents and the existing save/event/transaction code before editing.

## V20.68.6 required implementation packages

### P0 — Complete encounter lifecycle and escape
- Define a stable encounter/battle ID independent of the unordered character pair so a terminal encounter can be replayed while a later encounter between the same characters can be explicitly started.
- Add explicit encounter start/terminal command contracts; do not clear terminal state implicitly.
- Implement escape only if existing combat/world rules supply an authoritative eligibility/cost/resolution policy. Otherwise create a typed fail-closed policy boundary and fixtures; do not invent a success probability or movement effect.
- Verify active, won/lost, draw and escaped/winner paired session states, command replay and conflicting replay.

### P1 — Reward/event atomicity and recovery
- Inventory existing reward definitions and authoritative item/currency/XP grant services. Reuse those; never create a second grant authority.
- If no reward policy exists, define eligibility/award calculation as a versioned ruleset contract with explicit no-reward behavior until configured; no narrative/UI grants.
- In one authoritative transaction, persist both combatants, encounter status, combat log/event evidence and reward receipt; add unique settlement identity/idempotency and readback.
- Add injected-failure rollback, duplicate reward, command replay, process interruption, save/reload/resume and terminal replay fixtures.

### P1 — Explicit encounter intent and progression
- Add explicit `sparring | lethal` encounter intent only at encounter creation; never infer it from affinity, relationship or story text. Existing saves require a deterministic legacy-compatible migration.
- Implement the independent 12-tier battle-skill progression and five mastery realms only after locating the game's established progression formulas and distinguishing cultivation EP, ability tier, quality and proficiency. If the source project lacks the intended numeric tables, use a versioned ruleset/config contract with fail-closed unconfigured values rather than guessing.
- Preserve old-save compatibility, migration idempotency and rollback.

### P2 — Acceptance matrix and release
- Complete all pure domain, service transaction, replay, migration and regression fixtures.
- Verify no monsters/animals, no dual-mode/relationship/story/actionHandler changes, and no damage formula regression.
- Browser/IndexedDB/Windows runtime tests may be run if a supported environment is available; accurately report if unavailable. Never claim full runtime proof without it.
- Produce full ZIP, SHA/CRC, source diff, protected hashes, test evidence and V20.69 entry plan.

## V20.68.6 exit gate
All lifecycle/escape/reward/recovery/intent/progression contracts and their executable implementation/tests are present; unsupported gameplay values are explicitly configuration-gated rather than guessed; legacy saves are compatible; replay/rollback/readback pass; protected core flows remain unchanged. If a missing design decision genuinely blocks a safe rule, document the exact decision as a blocker rather than silently making it up, but do not spend another round reworking completed V20.68 components.
