# PRE-FIX-U04 / V578 — Canonical faction technique catalog and reference-aware lifecycle

- Canonical owner: U04 (PRE-R04); this extends the existing unified technique library, not a second library.
- Baseline: immutable PRE candidate `a5bd44879be467be25ecdf91e20d69b201fad806b712b432cc66a679b0ca9adf`.
- User-facing gap: faction technique offers were still raw duplicate records, old technique book entries could be orphaned, and no reference-aware catalog removal path existed.

## Implementation

- Added deterministic faction+offer → technique-definition IDs.
- Added strict conversion from legacy faction technique offers to validated immutable `TechniqueDefinitionRecord` records with source `faction`; custom effect profiles that cannot be reconstructed exactly fail closed instead of being silently recalculated.
- Canonical faction offers and their book-store entries now carry exact definition ID/version, template version, flags, eligibility gates and effect-profile snapshots.
- Existing technique book entries without a matching technique-offer row are recovered into the technique catalog instead of being dropped.
- Canonicalization is idempotent, handles root and city factions, batches definition creation, and runs under the authoritative transaction boundary with full post-command readback.
- A library edit synchronizes faction and book snapshots to the active immutable version. A retired definition is unlisted from faction and book catalogs; malformed or missing references fail closed.
- Added player-only service operations to add a selected canonical definition to a faction and remove a faction association. Removal also removes the linked book listing. If another faction still references the definition it remains active; if no faction does, unreferenced definitions are hard-deleted and referenced historical definitions are retired, preserving books/skills/archive evidence.
- The service reuses the one canonical technique library and existing reference scanner; no new skill or relationship store is introduced.

## Regression

- V578 covers generated faction catalogs, exact definition/book links, deterministic IDs, idempotent migration, legacy technique rows stored in course arrays, orphan book recovery, active-version synchronization, retired-definition unlisting, invalid/partial references and female-only dual-cultivation invariants.
- TypeScript compilation includes the new domain rules and service.

## Remaining closure

- FactionScreen picker, remove controls and library-editor synchronization are the next U04 subunit (V579).
- Full browser UI and SaveBundle roundtrip remain open; this unit is not a release acceptance.
