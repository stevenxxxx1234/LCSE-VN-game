# PRE-09/RES-01 — Separate Profession Book and Tool metadata catalogs

## Unit identity
- Unit: PRE-09/RES-01
- Parent checkpoint: feature/pre-01-02-technique-progression at fe3f65434da1385651799f3153e86b52fe35f221f91618e47a3964e78abc5829.
- Scope: introduce separate, versioned Profession Book Definition and Profession Tool Definition metadata catalogs.
- This unit is not PRE-09 or preparatory-stage acceptance.

## Delivered
- A reusable resource-catalog core validates exact Profession Definition snapshots, owned IDs, career-track consistency, skill/qualification/course references, provenance, immutable version history and source text.
- Profession Book Definitions have a distinct book kind, content-section structure, learning objectives and reading duration.
- Profession Tool Definitions have a distinct tool kind, operating modes, capabilities, use cases and explicit safety constraints.
- Both catalogs support atomic bulk creation, versioned updates, duplication within the same pinned Profession, AI-proposed-only creation, AI locked-field protection, explicit activation and append-only retirement.
- Historical records remain tied to the exact Profession Definition ID/version used when they were authored.

## Preserved boundaries
- These are metadata definitions only. They do not create a physical Item, inventory entry, tool instance, building, facility, course session, qualification credential, Character skill, learning-source record or NPC study task.
- They do not replace ItemType.PROFESSION_BOOK, isAbilityBook, resolveBookAbility, npcBookStudyRules or current book-learning transactions.
- A later separately reviewed bridge must connect a metadata Book Definition to an actual physical Item identity while retaining existing Item and NPC learning authority.
- Existing legacy Items and NPC learning behavior are not migrated or altered by this unit.

## Verification
- Adds test:pre09-resource-book-tool-catalogs and registers it in the active PRE workflow.
- Covers exact Profession snapshots, owner registration, skill/qualification/course references, bulk atomic creation, AI locks, prohibited occupation text, duplication, activation, retirement and corrupted version histories.
- Strict TypeScript, production build and existing PRE regression gates are required in the enclosing CI run.
