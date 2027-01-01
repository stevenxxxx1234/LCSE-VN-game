# PRE-FIX-U04 / V580a — Provenance-safe catalog synchronization and stale-write protection

- Canonical owner: U04 / PRE-R04; extends V578/V579.
- Faction technique offers derive the cultivation gate from the canonical ability-category registry.
- Legacy book order is preserved during canonicalization; existing book IDs, price, stock and membership gates remain unchanged while definition snapshots are refreshed.
- Deterministic IDs with historical versions but no active definition now fail closed rather than attempting to recreate a conflicting identifier.
- Canonical migration checks the country snapshot before commit. Add/remove commands carry the current world version and reject stale concurrent country writes.
- Player identity is checked before catalog add/remove; removal asks for confirmation.
- TechniqueLibraryPanel edits preserve the existing definition source, creator provenance and effect scope. Save/retire/delete now invoke faction catalog synchronization even when the panel is opened outside FactionScreen.
- Closing the FactionScreen's global library editor refreshes the selected faction view.
- Browser/SaveBundle acceptance additions are tracked in V580b and remain pending.
