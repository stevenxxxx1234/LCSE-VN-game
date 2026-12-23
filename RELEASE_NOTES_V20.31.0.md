# VN Simulator V20.31.0

## Faction program, identity and hiring consistency

### Added / changed
- Split faction cultivation methods (`techniqueOffers`) from vocational / education courses (`learningOffers`).
- Legacy technique rows stored in `learningOffers` are migrated to the dedicated technique catalog; the remaining course list can coexist with multiple cultivation methods.
- Sect defaults now generate five distinct method entries, with lore-sensitive element, discipline, spirit-method and secret-art variants. Sect course tracks remain separate and can include worldly / vocational skills.
- Company, school, government, association and research-institute courses and hiring roles now use organization type and faction description/name keywords.
- Library listings now retain exact `sourceOfferId`. Multiple tiers may share one AbilityId without collapsing book metadata; ambiguous legacy listings fail closed.
- Learning provenance distinguishes `faction_course` from `faction_technique`.
- Hiring openings are generated as multiple faction-profile-linked roles with skill requirements, department/business context and profile hash. The organization editor supports manual role and skill-threshold management.
- Removed “领袖” as a new role option. Legacy leader identity is migrated to “掌控人”; owner remains distinct from controller.
- Faction roster member clicks now open the selected character panel by stable CharacterId and initialize the NPC tab rather than defaulting to the protagonist.
- AI faction schema now prefers owner/controller names; old leader output remains compatibility-only.

### Compatibility and safety
- Old leader IDs/assignments map to controller. Ambiguous legacy names are not guessed; editing is blocked until a stable identity is selected.
- Old library entries are mapped by exact source OfferId or a unique/exact tier match. Ambiguous book references are rejected rather than overwritten.
- Active contracts that still reference the legacy generic opening keep their historical opening ID; the old opening is retired and new profile-specific roles are added.
- Course/technique catalogs allow tiered offers to share AbilityId only if category/subcategory are identical.

### Validation
- 33 automated test groups passed from the final source tree.
- Final ZIP will be independently extracted and the same `npm test` chain run again.
- Typecheck/build and browser/Windows E2E limitations are documented separately; do not interpret the source test pass as a Windows runtime certification.
