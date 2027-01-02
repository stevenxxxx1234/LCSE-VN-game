# PRE-FIX-REGRESSION-08 — V585 same-template batch fixture text validity

- Date: 2027-01-02
- Parent: PRE72-025 / PRE-G15 profession AI multi-template candidate lifecycle
- Scope: test fixture correction only; no production code changed.

## Reproduction

Expanded PRE-G15 fast preflight run `53274746690` passed V203/V247/V394/V507/V510/V555/V474/V516/V563/V564/V584, then failed at `tests/v585-profession-ai-multi-template.test.mjs:17`.

The V585 test intentionally verifies that repeating the same template remains valid for the single-template multi-item completion path. Its two sample descriptions were shorter than the domain's minimum valid profession-description length, so the builder correctly rejected the fixture with `PROFESSION_AI_SUGGESTION_TEXT_INVALID:0`. The distinct-template path earlier in the same test uses valid text and passed.

## Repair

- Replaced both short same-template fixture descriptions with valid-length, semantically distinct professional descriptions.
- Kept the intended contract: duplicate source IDs are rejected only when `requireDistinctTemplates=true`; same-template batch completion remains allowed.
- No production duplicate-source rule, text validator, profession lifecycle or import behavior changed.

## Acceptance

- Test commit: `925dd91a885a21bad056b650df1a96fb9b8422a68080634819930ceff1d09cde`.
- Status: FIX COMMITTED; fresh Linux/Windows candidate-lifecycle preflight pending.

## Follow-up stale multi-template UI source guard

After the same-template description fixtures were corrected, the next V585 run passed the domain builder test and the first UI assertions, then failed on a stale expectation that the panel disabled a selected template using `disabled={selected.lifecycle !== 'template' && selected.lifecycle !== 'proposed'}`. The current UI filters `multiTemplateChoices` to template/proposed lifecycle, excludes reference-only and non-repeatable unique templates, and disables generation until at least two eligible templates are selected.

- Replaced the obsolete single-template selector assertion with a guard for the current `selectedMultiTemplates.length < 2` generation threshold.
- Existing guards still verify eligible template filtering, story/erotic routes, and source snapshot freshness.
- No production UI behavior changed.
- Follow-up test commit: `047cafeaf0382b912248a3208746903b1ca6c1dbce61b0c67a4ac5145ca21d10`.

