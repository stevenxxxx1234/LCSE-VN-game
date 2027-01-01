# PRE-FIX-U02/V555-T — Technique AI route regression test alignment

- Owner: existing PRE-FIX-U02 / V555; no new parallel feature unit.
- Root cause: the new source-level test asserted prompt phrases not present in either provider prompt, although the prompts did encode the intended story/erotic distinction and numeric-authority boundary.
- Correction: assert against the exact provider wording actually shipped; retain checks for both providers, Gemini global content policy, deterministic eligibility and preview-only editor behavior.
- Aggregate test hygiene: remove accidental second invocation of V394/V404/V555 from `npm test`; each suite runs once.
- Scope: test and package script only. No game runtime or gameplay rule changed.
- Acceptance: targeted V555 test, aggregate suite and browser E2E remain required.
