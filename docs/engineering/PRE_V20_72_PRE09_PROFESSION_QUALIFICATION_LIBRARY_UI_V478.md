# PRE-09/V478 — Profession Qualification Browser Library

## Unit identity

- Unit: `PRE-09/V478`
- Parent: `7cf6782ce254f322c133fcbff2ffd29d758c60867ae92bdc608aa64de528562d`
- Branch: `feature/pre-01-02-technique-progression`

## Delivered

- Adds `ProfessionQualificationLibraryPanel` and opens it from the existing Profession Definition Library.
- Lists versioned qualification definitions with filters for profession, qualification kind, search text and retired lifecycle.
- Creates new `draft` definitions bound to a real current Profession Definition. The default draft derives its initial skill evidence from that profession's own skill-tree node; advanced JSON exposes the complete established qualification schema.
- Supports immutable-version edit, duplicate-as-draft, append-only retirement and incoming prerequisite-reference display.
- Reuses the existing `useWorldStore` operations for create/update/duplicate/retire. All changes continue through `commitProfessionQualificationLibraryMutation`, profession revision checks, atomic command persistence, schema validation and readback.
- Invalid qualification-library state disables writes (fail closed).

## Protected boundaries

- Profession Qualification Definitions remain separate from a Character's issued Credential.
- The editor does not activate a qualification, evaluate evidence, issue/renew/revoke a credential, award Character skills, charge tuition or change an employment contract.
- Gender eligibility follows the bound Profession Definition; the editor cannot loosen or invent an independent gender override.
- Existing faction courses, book study, dual-mode interaction and global content policy are not modified.

## Verification

Adds `test:v478-profession-qualification-library-ui` and the active feature workflow step. The contract test verifies the parent navigation, canonical catalog resolvers, store-command use, qualification schema fields, fail-closed validation and the explicit no-issuance boundary. Full TypeScript, production build and the inherited PRE/technique/NPC/mode/persistence checks remain in Actions.
