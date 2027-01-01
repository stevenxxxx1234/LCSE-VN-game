# PRE-FIX-REL-15 — Profession library browser fixture return-shape parity

- Date: 2027-01-01
- Scope: browser acceptance fixture only.
- Evidence: Windows run #12 / `53153160613` passed the complete `prestage-turn-recovery.mjs` sequence, including V537, V539, V540 and V542. It then failed in `prestage-initial-technique-bootstrap.mjs:203` while measuring the profession library.
- Root cause: production `resolveCurrentProfessionDefinitionCatalogV1` returns `ProfessionDefinitionV1[]`, but the browser fixture treated it as an object with a `.definitions` property. This stale test shape caused an undefined `.length` access; it did not indicate a production library failure.
- Correction: use the returned array directly for baseline count, post-preview count and imported proposal filtering.
- Protected behavior: profession library storage, proposal preview/import rules, female-only eligibility, erotic/story prompt routing, and initial technique bootstrap remain unchanged.
- Validation: new Linux and Windows acceptance workflows triggered; prior Windows run remains failed.
