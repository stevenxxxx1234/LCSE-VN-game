# PRE-FIX-U04 / V579 — Faction technique catalog UI and library synchronization

- Canonical owner: U04 / PRE-R04; extends the V578 canonical faction catalog service.
- No new technique library, skill store or duplicate faction catalog authority was introduced.

## UI changes

- FactionScreen now exposes a dedicated picker limited to active `technique`, `spirit_technique` and `secret_art` definitions in the unified technique library.
- Selecting a definition links its exact immutable ID/version into the faction technique catalog and creates the linked technique-book listing through the V578 authoritative service.
- Each faction technique row exposes an explicit remove-from-this-faction action; the service removes its linked book listing and applies shared-reference-aware retirement/deletion.
- A direct entry to the existing unified TechniqueLibraryPanel lets the player edit, retire or delete canonical definitions. Library changes trigger faction/book snapshot synchronization; retired definitions are unlisted.
- The selection panel can restrict selectable categories without changing the global library editor or existing selection-mode callers.

## Regression

- Added V579 source guards for picker category restrictions, add/remove actions, library editor entry, canonical sync and reference-aware service lifecycle.
- V578 domain/service regression remains in the aggregate suite.

## Remaining closure

- Real browser add/edit/remove flows and SaveBundle persistence/readback are still required before PRE72-007 can close.
