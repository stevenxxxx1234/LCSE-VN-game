# PRE-FIX-REL-05 — V232 character-policy source guard

- Owner: PRE-FIX-REL-05 (static regression test correction).
- Evidence: CI run `53066612145` passed typecheck/build, async mutation audit, V226 world-clock guard and preceding tests; V232 then failed at the assertion for new AI-generated character protection flags.
- Baseline comparison: `stores/useCharacterStore.ts` is byte-identical between immutable baseline `a5bd4487...` and current remediation branch.
- Root cause: test expected a stale variable/property expression `existing.characterId`; actual store logic correctly uses `existingCharacter`, preserving existing user settings and defaulting new characters to false.
- Repair: assert the actual existing-character conditional, also verify the protagonist-exclusive default and the sanitizer's final protected policy fields.
- Scope: test + report + issue register only; no character identity, relationship, death-protection or gameplay code changed.
- Acceptance: full suite and browser CI remain pending.
