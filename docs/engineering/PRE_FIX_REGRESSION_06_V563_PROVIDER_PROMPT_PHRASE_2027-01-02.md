# PRE-FIX-REGRESSION-06 — V563 provider prompt wording false negative

- Date: 2027-01-02
- Parent: PRE72-011 / PRE-G15 candidate text route
- Scope: test assertion portability only; no production prompt or mode semantics changed.

## Reproduction

Windows PRE-G15 preflight run `53274395061` passed V203, V394, V507, V510, V555, V474 and V516, then failed at `tests/v563-profession-erotic-completion.test.mjs:49`.

The test required both providers to contain the exact phrase `completionMode 是只读的文本完善路径`. The OpenAI-compatible provider uses that phrase, while the Gemini provider uses the semantically equivalent `completionMode 是只读文本完善路径`. Both prompts explicitly state that completionMode is read-only, both preserve `referenceExamples`, both restrict the erotic route to female-only female-exclusive profession templates, and both prohibit switching the game story/erotic interaction mode or changing rules.

## Repair

- Replaced the brittle exact Chinese phrase check with semantic guards requiring `completionMode` and `只读` in both provider prompts.
- Existing checks for `referenceExamples`, no mode switching, femaleOnly and numeric/rule immutability remain.
- No production provider prompt, dual-mode entry, character identity, relationship, eligibility or content policy changed.

## Acceptance

- Test commit: `7482e827afb9f85371ef105550ed62e820cf3e15026ffbe2f18d2c95340b0dac`.
- Status: FIX COMMITTED; fresh Linux/Windows candidate-lifecycle preflight pending.
