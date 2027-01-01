# PRE-FIX-U04 / V580b — Real-browser faction catalog and SaveBundle roundtrip

- Extends U04 / PRE-R04; no duplicate catalog owner.
- Chromium playable E2E now seeds two factions, canonicalizes their technique catalogs, adds a definition from one faction to the other, edits the shared definition as a new immutable version, verifies both faction offers and book listings synchronize, and removes one association while preserving the other faction's active reference.
- SaveBundle roundtrip now includes a canonical faction technique offer, its linked book listing and the canonical definition. The test verifies tampered import leaves them unchanged, full import restores exact IDs/versions, and pre-import backup restore recovers the same catalog.
- V578 regression now checks cultivation-gate preservation and fail-closed handling of deterministic IDs with non-active history.
- V579 source guards now check library edit/retire/delete invokes catalog sync and preserves definition provenance/effect scope.
- PRE72-007 remains PARTIAL until the full workflow passes and the browser/persistence assertions are green.
