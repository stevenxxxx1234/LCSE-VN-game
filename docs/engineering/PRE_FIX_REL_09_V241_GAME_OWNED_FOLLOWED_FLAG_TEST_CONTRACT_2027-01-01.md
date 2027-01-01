# PRE-FIX-REL-09 — V241 game-owned follow-state contract

- Date: 2027-01-01
- Engineering unit: PRE-FIX-REL-09
- Scope: regression harness only; no production gameplay code changed.
- Trigger: full remediation CI run 53099801969 passed TypeScript and production build, and completed the 3,600-day PRE-11 world-tick cruise, but then failed at `tests/v241-regression.test.mjs:26`.
- Root cause: the test expected `Object.hasOwn(initial.protagonist, 'isFollowed') === false`, while `domain/initialGamePayload.ts` explicitly removes provider-supplied `isFollowed` and writes the game-owned value `isFollowed: false`. The test contradicted the implementation's documented security boundary and return type.
- Repair: change the fixture to supply the untrusted value `isFollowed: true`; assert the returned protagonist owns the field and its value is `false`. This tests that provider output cannot set follow-state, rather than incorrectly requiring the game-owned field to be absent.
- Protected scope: no change to `domain/initialGamePayload.ts`, character identity, follow mechanics, dual-mode rules, relationship logic, world progression, content policy, or save format.
- Validation: pending a fresh full acceptance workflow on this commit. This report does not claim PRE-stage acceptance.
- Next gate: full `npm test`; then U03, dual-mode/settlement/archive suite, Playwright browser opening/ordinary play/save-load/dual-cultivation/production bundle and release artifact integrity.
