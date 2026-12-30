# PRE-CORE/V543 — Legacy narrative validator context precision

- Status: `IMPLEMENTED / TARGETED_CI_VERIFIED / FULL_PRE_CI_PENDING`
- Unit: `V543` (cross-cutting PRE content-policy adapter correction)
- Scope: `services/validatorService.ts`, its direct regression test and PRE/browser CI wiring.
- Non-goals: no change to the canonical global content policy, dual-mode rules, relationship rules, narrative generation policy, world state, or transaction ownership.

## Root cause

The legacy text validator used a character class built from multi-character non-human phrases. Because `天使` was inserted into a character class, it rejected the ordinary character `天` anywhere, including the valid time phrase `一天`. Its broad comparison regexes also rejected ordinary non-comparative language such as `例如`、`比如`、`如期`、`如实`、`如果`、`似乎` and `相似`, despite the canonical policy already distinguishing those uses.

This created a second, less precise validator after the canonical structured-payload and dual-mode checks. A compliant one-day dual-cultivation scene could therefore remain stuck in narrative retry instead of reaching the existing authoritative world-advance and settlement path.

## Change

1. Global terms and character bans now delegate to `findForbiddenWorldTerms` from `domain/worldContentPolicy.ts`. Phrase `天使` remains prohibited, while `一天` and other ordinary uses of `天` are no longer false positives.
2. The legacy standalone-`神` exception rule remains intact. Additional legacy exclusions for `狸`、`仙`、`佛` are retained rather than silently broadened or removed.
3. Female-only descriptive vocabulary and comparison markers are evaluated only in female-context sentences through `findForbiddenFemaleDescriptionTerms`. Actual female metaphors/descriptive violations remain rejected; non-comparative forms are accepted.
4. The authoritative `dualModeValidator` remains in place and still checks all narrative fields with the actual selected female target names. No validation layer was bypassed or weakened.

## Regression coverage

`tests/v543-legacy-validator-context-precision.test.mjs` verifies:

- A compliant one-day narrative containing `一天` remains unchanged.
- `如果`、`如实`、`例如`、`如期`、`似乎` and `相似` remain valid non-comparative language.
- `眼神` remains valid under the legacy standalone-`神` exception.
- `天使`, the animal character in `马路`, female comparison markers and female-only metaphor/descriptive terms remain rejected.

Command: `npm run test:v543-legacy-validator-context-precision`.

## Verification

- Browser/IndexedDB workflow Run #52802645573 on active branch HEAD `b92c035f92a7afca1dbe000ce143b69ed36bc77ab78786467c59debc282c4704`: PASS. Its PRE-CORE/V543 test step passed, as did V537, V540, V541, Chromium startup/turn recovery and SaveBundle export/import.
- Full PRE workflow for the later active HEAD is tracked separately; targeted browser success does not itself mean the entire PRE-01—PRE-12 stage is accepted.
- The V542 dedicated browser E2E branch has incorporated the V543 validator correction and is running the complete production dispatch/settlement/archive path. Its result is recorded in the live crosswalk after completion.

## Acceptance boundary

V543 closes the false-positive behavior of the legacy text adapter only. It does not close PRE-04 by itself. PRE-04 remains open until the V542 real browser journey completes production narrative dispatch, one world-time advance, authoritative dual-cultivation settlement, transaction commit and complete StoryArchive snapshot readback after refresh.
