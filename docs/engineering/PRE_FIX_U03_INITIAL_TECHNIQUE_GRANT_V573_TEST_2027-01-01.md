# PRE-FIX-U03 / V573 — Initial library technique grant regression suite

- Owner: PRE-FIX-U03/V573.
- Added `test:v573-initial-technique-grant` to the aggregate suite.
- Coverage: new learning-source kind and normalization; unknown provenance fail-closed; exact definition ID/version resolution and commit-time revalidation; time-zero-only gate; canonical book-to-ability builder; no physical book consumption; female/dual eligibility; authoritative runtime reference validation; post-command readback; CharacterScreen selection-mode wiring.
- This test is a source/contract guard, not browser proof. SaveBundle roundtrip and a real UI grant scenario remain required.


## V592 follow-up: production bootstrap browser test is now part of release CI

- The existing `tests/browser/prestage-initial-technique-bootstrap.mjs` was not previously wired into the remediation workflow.
- V592 adds the package script and workflow step so the test executes against the actual Vite app and Chromium.
- It drives the real setup/opening flow, verifies the production `world.initialize` command commits, and reads back the protagonist's exact initial technique definition/version, deterministic runtime tier/proficiency/EP/use counters, and effect profile.
- The same browser script also verifies profession AI proposal previews remain non-authoritative until explicit import. It does not replace the separate V591 clone/multi-template test.
- CI execution pending; PRE72-006 remains partial until the current workflow and save-bundle roundtrip checks pass.
