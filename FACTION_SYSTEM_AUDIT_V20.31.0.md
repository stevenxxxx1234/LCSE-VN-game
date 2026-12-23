# Faction / Organization System Audit — V20.31.0

## Baseline and design alignment

- Code baseline: V20.30.0 source install archive, SHA-256 `bc9adb734db214f308a103983fce4e5120d9d47f16bad90d149672cb2c223eb3`.
- Reviewed source design documents: `动态世界游戏系统架构设计方案.docx` and `游戏内容完整优化表.docx`.
- Scope: faction generation, cultivation methods, vocational courses, library listings, hiring openings, role identity, roster-to-character panel navigation, and legacy migration.
- No P1/P3/P4/P5/P6 phase is declared complete by this focused feature repair.

## Canonical catalog model

1. `Faction.techniqueOffers` is the dedicated cultivation-method catalog. It accepts `technique`, `spirit_technique`, and `secret_art` only.
2. `Faction.learningOffers` is the vocational / education course catalog. Technique categories are rejected from this catalog.
3. `Faction.libraryOffers` is the physical-book / library listing catalog. Each new listing stores `sourceOfferId`; `abilityId` can intentionally be shared by a tiered progression (foundation / advanced / high-tier).
4. `LearningSourceKind` distinguishes `faction_course` and `faction_technique`; learned abilities keep a single AbilityId record and provenance rather than creating duplicate skill systems.
5. `validateFactionProgramCatalogs` allows multiple tiered OfferIds for one AbilityId only when category and subcategory remain identical. Conflicting category definitions fail closed.

## Lore-driven faction generation

- New sects receive multiple distinct cultivation-method entries rather than one generic method. Element, discipline and lore keywords influence names/categories/descriptions.
- Sect courses remain separate and can teach life-profession or cultivation-profession skills (for example, alchemy, herbal/medical work, crafting, education or administration).
- Companies, schools, governments, research institutes and associations receive course tracks based on organization type plus faction name/description keywords.
- Generated job openings are multiple role profiles selected from organization type and faction lore. Each includes required skill category/subcategory, minimum skill tier, position tier, salary, department, business domain, and deterministic profile hash.
- Existing user-authored job openings are preserved. The legacy one-row `:job:foundation` default is replaced with profile-linked roles; if an active contract still references the old opening ID, that old row is retained but retired and new openings are appended.
- The editor now permits manual changes to job title, duty description, skill category/subcategory, minimum/position tier, salary and remaining slots. Saved openings become `manual` and are not silently regenerated later.

## Library integrity

- New library listings bind to the exact OfferId, not only AbilityId.
- Legacy listings without `sourceOfferId` are upgraded only when a single candidate exists or one candidate exactly matches ability name/category/subcategory/tier/quality.
- Ambiguous legacy listings fail closed during faction save; the service does not guess which tiered course/book was intended.
- Deleting a course or technique that is still referenced by library stock is blocked until the listing is handled.

## Role identity and compatibility

- New UI and AI schema use `owner` and `controller`; the separate `leader` option has been removed from the editor.
- `controller` is presented as “掌控人（所有者兼最高管理者）”. `owner` is the separate property-owner role that does not imply day-to-day management.
- Legacy `leaderCharacterId` and legacy `roleAssignments.roleKind === 'leader'` migrate to canonical controller identity. Legacy leader names migrate only when a unique Character match exists; unresolved/ambiguous names remain visible and saving is blocked until the user explicitly selects the correct CharacterId.
- AI-generated owner/controller display names migrate to stable CharacterIds only when uniquely resolvable. Unresolved values are preserved for manual resolution rather than discarded.
- Old API callers passing roleKind `leader` are normalized to `controller`.

## Roster character-panel navigation

- Faction roster clicks pass CharacterId first.
- CharacterScreen accepts `initialSelectedCharacterId`, initializes the NPC tab for an externally selected roster member, resolves the selected NPC by ID, and compares protagonist identity by CharacterId rather than display name.
- Display-name fallback remains only for old callers without a stable ID.

## Tests and known limits

- Full npm regression chain: 33 test groups passed, including new V20.31 faction profile/catalog/source-guard tests.
- TypeScript syntax transpilation scan: 152 non-declaration TS/TSX files, 0 diagnostics.
- Async-context scan: 153 TS/TSX files, 0 violations.
- 14 protected relationship / interaction-mode / erotic-system files match V20.30.0 byte-for-byte.
- Full `npm run typecheck` remains blocked by absent `vite/client` definitions in this container; `npm run build` remains blocked because the Vite executable/dependencies are not installed.
- Browser IndexedDB persistence, multi-tab behavior, and Windows desktop E2E are not certified by this source-only container run.
