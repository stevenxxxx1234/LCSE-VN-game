# PRE-FIX-REGRESSION-04 — V555 main-cultivation erotic-text eligibility assertion

- Date: 2027-01-02
- Scope: stale test expectation only; no production code changed.
- Parent areas: PRE72-003, PRE-G05 and PRE-G15 candidate text proposal boundary.
- Baseline remains immutable at `a5bd44879be467be25ecdf91e20d69b201fad806b712b432cc66a679b0ca9adf`.

## Reproduction

The expanded PRE-G15 fast candidate-lifecycle preflight run `53273777810` failed in `tests/v555-technique-ai-single-and-mode-completion.test.mjs:22`.

The same test already asserted and executed successfully at lines 12–14 that a female-only main cultivation technique is eligible for the erotic *text completion* route even when `dualCultivation=false`. A duplicate later assertion still expected that exact candidate to throw `TECHNIQUE_AI_EROTIC_COMPLETION_NOT_ALLOWED`. Those assertions contradicted each other.

## Correct contract

- Female-only is the broader eligibility attribute.
- The main cultivation technique can use the erotic text-completion route when female-only, even without the narrower dual-cultivation marker.
- The dual-cultivation marker remains a separate, narrower runtime/interaction rule. Allowing text completion does not automatically set or infer `dualCultivation=true`.
- Auxiliary and secret-art erotic completion remains restricted to the eligible dual-cultivation subtype; ordinary combat technique categories remain ineligible for the erotic route.

## Repair

- Replaced the stale duplicate `assert.throws` with `assert.doesNotThrow` and an explicit assertion message.
- No production rules, mode validators, female-only semantics, dual-cultivation flags, prompt routes or content bans changed.
- The V555 test is part of the fast Linux/Windows PRE-G15 candidate-lifecycle preflight and the full aggregate suite.

## Acceptance

- Test commit: `2530828c430bc7f9e1233519365feb67feba9f4469967142b4e732194386b993`.
- Status: FIX COMMITTED; fresh Linux/Windows candidate-lifecycle preflight pending.
