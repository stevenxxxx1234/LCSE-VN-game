# Architecture Implementation Status — V20.47.0

- Initial world pipeline remains: spark → AI template fill → player edits/confirm → AI opening + cultivation map → authoritative template/world transaction.
- AI remains a candidate generator; deterministic application code remains the authority for content validation, character identity, and numerical state.
- Global world-content policy remains applied recursively to AI response strings and keys.
- Female-description comparison rules are now contextual and field-scoped; this is not a relaxation of the prohibition on female metaphors.
- Confirmed-template preflight happens before undo-history clearing, AI calls, map parsing, or the world initialization transaction.
- Saved-template restore uses the existing IndexedDB key; no new storage database, schema version, or duplicate draft store was introduced.
- `SCHEMA_VERSION=28` unchanged.
- Story/erotic prompt rule files, dual-mode validator, character numerical calculations, world graph, faction, relationship, inventory, and dynamic simulation modules are unchanged.
