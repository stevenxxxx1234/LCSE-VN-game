# PRE-09/V470 — Profession Definition Library Editor UI

## Unit identity

- Unit: `PRE-09/V470`
- Parent: `17b8e980fe87873f5973a01094649ea70cb0ca48af275e040c2b9686ffbd3f5b`
- Branch: `feature/pre-01-02-technique-progression`
- Goal: expose the V467–V469 profession definition catalog and versioned library through the existing browser game UI.

## Delivered

1. Adds `components/ProfessionDefinitionLibraryPanel.tsx`, reachable from the existing Faction/World Management screen. The profession library is global and is not attached to any one faction's employment-contract list.
2. Catalog browsing supports search, life/cultivation tracks, female-only filter and optional retired-history view. It displays each template's lifecycle, career ladder, skill nodes, entry requirements, qualifications, tool/facility/course/book/job-profile links, salary/promotion/transition/retirement rules, uniqueness and private-service policy.
3. Manual editor supports versioned name, description and category-tag updates. Each save increments the immutable definition version and calls the WorldStore authoritative update command; validation rejects forbidden content and invalid identity/reference/policy data.
4. Single-template duplication calls the library's existing duplicate operation. Atomic batch template creation uses the existing bounded bulk-create rule (up to 100 rows), remaps copied skill-node IDs/prerequisites and resets world-unique ability claims so clones do not duplicate exclusive identities. Female-only/template constraints remain copied and are validated.
5. Retirement is an append-only lifecycle version. The UI deliberately does not physically delete a definition or erase historical references.
6. The UI explicitly separates profession career grades from Ability skill ranks and organization position grades. Template editing does not activate a live career, hire a Character, award a qualification or change existing contracts.

## Honest scope boundary

The provider-backed one-click AI profession completion/proposal pipeline is not implemented in this unit and the UI says so. V467/V468 can validate future AI proposals and locked fields, but that does not mean an AI provider currently submits them. Qualification/education course registries, contract-level private-service target assignment, unique ability reservations, and evidence-gated world evolution are also future units.

## Verification

- Adds `test:v470-profession-definition-library-editor` for navigation, filters, authoritative edit/bulk/duplicate/retire wiring, lifecycle safety text and no direct store mutation.
- The feature workflow runs full TypeScript and browser production build, then V467–V470 domain/persistence/editor checks and the existing PRE regression suites.


## V470 safety hardening

The editor now validates the persisted library state before enabling mutation controls and catches invalid state during list filtering. Corrupt library state fails closed rather than crashing the screen or allowing edits against an untrusted catalog.


## V471 extension — editable profession skill-tree nodes

The editor now supports adding, removing and revising profession skill-tree nodes, including category-appropriate subcategories, minimum Ability skill rank, core/supporting role and prerequisite-node edges. The career track determines the only legal Ability category (`life_profession` versus `cultivation_profession`), and rank options use that existing category's own max rank. Saving still creates a new immutable Profession Definition version through the existing WorldStore command. This remains a profession-definition graph; it does not directly grant skills to a Character or change existing Ability ranks.
