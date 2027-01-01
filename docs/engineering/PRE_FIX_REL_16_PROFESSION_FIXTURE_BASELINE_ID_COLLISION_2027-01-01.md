# PRE-FIX-REL-16 — Profession library fixture baseline-ID collision

- Date: 2027-01-01
- Scope: browser fixture only; no production profession catalog or library code changed.
- Evidence: Windows run #14 / `53154142014` passed V537/V539/V540/V542 and reached the profession-library UI fixture. The fixture then failed with `PROFESSION_LIBRARY_DEFINITION_ID_EXISTS:profession.life.legal-services`.
- Root cause: `mountProfessionDefinitionLibraryPanel` created a fresh empty override history and attempted to create IDs that already exist in the immutable default profession catalog. The fixture ignored the live world's resolved catalog and violated the library's stable-ID uniqueness rule.
- Correction: seed from the current live profession library, resolve existing catalog IDs, and create only genuinely absent IDs. This preserves world-generated/player-authored library state and avoids re-creating baseline catalog definitions.
- The previous V550 baseline diagnostic is retained as a guard that the opening-world library projection is a valid array.
- Protected behavior: profession catalog identities, immutable template baselines, proposal preview/import, activation gates, world-generation data and all game mechanics remain unchanged.
- Validation: fresh Linux and Windows acceptance workflows triggered; Windows run #14 remains failed and is not acceptance evidence.
