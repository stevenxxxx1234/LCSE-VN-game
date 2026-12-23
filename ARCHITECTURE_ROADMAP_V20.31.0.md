# Architecture Roadmap — V20.31.0

1. Finish P1-A persistence inventory: every IndexedDB key, Store, save/export field, media Blob, portrait/video reference and import/recovery mapping.
2. Complete real-browser import → reload → export → re-import tests, including quota failure and multi-tab conflict.
3. Continue P1-B stable CharacterId/WorldGraph/LocationId/PositionId write-path audit and ensure all mutations originate from parent GameCommand transactions.
4. Enter P1-C only after P1-A/P1-B exit criteria are satisfied: build a cross-Store transaction matrix for item ownership, equipment, wallets, stock, profession contracts and ledger.
5. Complete P1-D relationship and event business lifecycle, then P1-E NPC proposal/command/action lifecycle, then P1-F persistence recovery.
6. Continue P3, P4, P5 and P6 according to the content plan; V20.31's faction hiring repair is a focused P5 prerequisite, not completion.
7. Handle P2 inheritance only after all preceding phases are stable.

Cross-cutting rules remain: stable IDs; GameCommand as the authoritative mutation boundary; AI produces candidates only; one canonical owner per domain; idempotency; atomic Store commits; snapshot/event-journal recovery; no silent partial writes.
