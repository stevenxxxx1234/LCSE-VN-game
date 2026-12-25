# PRE-09/V468 — Versioned Profession Definition Library Rules

## Unit identity

- Unit: `PRE-09/V468`
- Parent: `2541231dbee5d48d526633c66c2ce55f555148299a96971ef3a1c35303328967`
- Branch: `feature/pre-01-02-technique-progression`
- Purpose: provide the deterministic append-only version and library-management domain contract used by the later world-store, editor and save-bundle integrations.

## Delivered

1. System seeds remain immutable defaults; a world with an empty override library resolves the 13 V467 seed templates. A world edit creates a versioned override without editing the static seed catalog.
2. Profession definitions have append-only version snapshots. A seeded template first edited in a world records its seed V1 baseline and the new V2 snapshot; a new custom template starts at V1. Current version is derived from the highest committed version, never by mutating an older snapshot.
3. Manual create and bounded batch create validate every definition, check ID collisions and the whole resulting catalog's globally unique profession/ability claims. AI-created records must be `proposed`, use AI provenance and may not be directly activated.
4. Updates use optimistic expected-version checks. AI updates use V467's lock-aware proposal validator; manual changes still pass the complete definition/global-content validator. Direct activation is rejected here and reserved for a later evidence/authorization gate.
5. Duplicate makes a new player-authored template, remaps internal skill-node/prerequisite references, preserves its female-only template constraints, and resets global uniqueness to repeatable to avoid cloning an exclusive identity.
6. Retirement creates a new immutable version marked `retired`; normal catalog listing hides retired entries while reference analysis can include them. No hard deletion is done in this unit.
7. Current catalog filters and inbound profession-reference discovery cover entry prerequisites and career transitions.
8. Library state validation checks schema, revision, record IDs, immutable version identity, continuous version history, allowed change kinds, every definition, and current-catalog uniqueness.

## Preserved boundaries

- `types.Profession` is still the live employment contract, not redefined as a profession template.
- Existing Ability skill ranks, career grade rules (life 5 / cultivation 12), organization position grades, academy learning rules and hire service are unchanged.
- No employment contract, position, qualification, course, school, unique-ability reservation or world fact is activated by editing a library template.
- The global dual-mode and content prohibition stays enforced at every definition validation; cooking/food, animal-derived and other forbidden occupations cannot enter through hidden skill-subcategory/tag metadata.
- No changes to story/erotic dispatch, shared Character/relationship authority, female-only technique gates or existing dual-cultivation behavior.

## Not claimed

V468 is the pure versioned domain/library engine. It does not yet write this state to `useWorldStore`, add it to SaveBundle, render the profession editor, create course/school/qualification registries, enforce contract-level private-service targets, reserve unique abilities at runtime, or activate a world-evolved profession. Those are distinct follow-on units. PRE-09 and the PRE-stage are not yet accepted.

## Verification

- Adds `test:v468-profession-definition-library`.
- Tests cover static-seed resolution, custom create, duplicate ID checks, AI proposal state, seed baseline capture, version progression, stale-write rejection, AI locks, manual edits, identity immutability, activation gate, duplication/remapped skill refs, female-only preservation, uniqueness reset, inbound prerequisites/transitions, filtering, bulk creation, retirement and corrupt history/global-policy rejection.
- Full feature Actions remains the gate for strict TypeScript, production build, V467/V468 and PRE regressions.
