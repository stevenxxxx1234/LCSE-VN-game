# PRE-04/V496-R3 — Dedicated dual-cultivation scene selection UI

## Scope
The existing 情爱交互 panel's 双修 shortcut opens a dedicated selector. Other shortcuts retain the old `InteractionInstructionDialog` and `confirmAction` flow.

## UI behavior
- Reads the single authoritative Character collection and current erotic-mode target list.
- Lists only unique, living female NPCs who own one or more permitted female-only and female-NPC-only dual methods.
- Allows choosing one or more participants; each selected NPC must choose one or more owned dual methods.
- Preselects the active female dual main-heart method when present.
- Supports integer hours, days, 30-day months, or 365-day years, capped at ten years.
- Uses request-scoped `targetNames` plus stable CharacterIds; it does not modify shared mode-specific target stores.
- Uses the existing prompt-composition helper and triggers local UI media before game dispatch.

## Preservation
- All submitted actions remain `mode: 'erotic'` and `source: 'erotic-panel-action'`.
- No direct Character, EP, affinity, relationship, inventory or world-time mutations occur in the component.
- All authority remains server-side in action dispatch, domain validation, segment snapshot and post-commit settlement.
- Existing non-dual shortcuts are unchanged.

## Tests
`tests/v498-dual-cultivation-scene-ui.test.mjs` checks shortcut routing, old dialog retention, female-only method eligibility, request-scoped target IDs, duration conversion, main-heart preselection, UI media ordering, and the absence of direct state writes. Full TypeScript and CI remain required for stage acceptance.
