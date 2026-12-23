# Architecture Implementation Status — V20.31.0

## Implemented in this release
- Separate faction cultivation-method and vocational-course catalogs.
- Exact OfferId-to-library listing links, safe tiered AbilityId sharing, and fail-closed legacy listing resolution.
- Lore-driven multi-role hiring defaults and manually editable job openings with exact skill category/subcategory linkage.
- Legacy leader → controller identity migration, stable owner/controller name resolution, and unresolved-name preservation.
- CharacterId-first faction roster navigation to the selected NPC character panel.
- AI faction generation schema updated to prefer owner/controller terminology.

## Still partial / not claimed complete
- P1-A remains partial; media Blob/asset cross-device and full browser round-trip audit is outstanding.
- P1-B remains partial; full parent-transaction provenance and location/scheduler write-path audit is outstanding.
- P1-C/D/E/F remain outstanding as recorded in the phase roadmap.
- P5 remains partial: this release fixes faction/job/skill linkage but does not complete the enterprise economy, equity, payroll, recruitment pipeline or stock-market lifecycle.
- P6 remains partial; autonomous NPC work/trade/production is not complete.
- P2 inheritance remains last.

## Verification limits
- Automated test chain passes (33 groups).
- TypeScript syntax scan and async-context scan pass.
- Full project typecheck and production build cannot be completed in this container due missing Vite dependencies.
- Browser IndexedDB and Windows E2E are not tested here.
