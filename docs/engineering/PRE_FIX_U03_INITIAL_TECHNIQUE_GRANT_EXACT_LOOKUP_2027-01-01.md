# PRE-FIX-U03 / V573-R — Exact definition lookup for initial grant

- Owner: PRE-FIX-U03/V573 immediate hardening.
- Review finding: the grant path initially passed an ID/version-only object to the full book-snapshot validator. That helper correctly expects all snapshot metadata and therefore was the wrong API for a definition lookup.
- Correction: resolve exactly one library record by definition ID + version, validate the complete canonical record, and recheck the same exact version/status inside the authoritative mutation. The final AbilityRecord continues through the runtime ability-reference validator.
- No new subsystem, no change to ordinary book study/insight/faction learning.
- Tests and full CI remain pending.
