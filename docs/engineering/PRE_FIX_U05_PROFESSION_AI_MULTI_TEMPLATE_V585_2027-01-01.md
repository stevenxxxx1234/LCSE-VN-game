# PRE-FIX-U05 / V585 — Distinct-template profession AI completion

- Canonical owner: U05 / PRE-R12; extends V563/V564/V584.
- The previous batch path repeated one selected template N times. The new UI allows selection of 2–20 distinct, non-active, repeatable templates and generates exactly one proposal per selected template in one AI batch.
- Each seed/proposal is built from its own source template; life/cultivation track, career cap, female-only eligibility, skill subcategories/tree, salary, promotion, retirement, qualification and private-service constraints are preserved per template. AI only supplies display name and description.
- Story-path batches support mixed ordinary/female-only templates while preserving each source's original eligibility. Erotic-path multi-template generation is exposed only when every selected template is female-only; it requires the existing female-erotic reference example. The reference-only template is never a generation source.
- Non-repeatable uniqueness templates are excluded from auto-cloning under V584; no world-unique or protagonist-only rule is weakened. Active/retired definitions are not offered as clone sources.
- Proposal import records every source template ID/version/lifecycle and rejects the entire batch if any source changed since generation. AI proposals remain preview-only until explicit import as proposed candidates; they are not activated or written as world rules.
- Added V585 builder and UI regression tests. Full browser/provider-mock interaction acceptance remains pending.


### V585 follow-up

- The template selector now includes only `template` and `proposed` lifecycle records; active/retired definitions cannot accidentally enter the clone path. The editor's “以此为模板” action is disabled for active definitions. Manual clone helper also rejects active/retired source records.


## V590 follow-up: distinct-source enforcement without breaking single-template batches

- Multi-template AI completion now passes `requireDistinctTemplates: true` to the domain proposal builder; duplicate source definition IDs are rejected before candidate construction.
- The guard is deliberately opt-in: ordinary single-template batch completion still supports multiple proposals derived from one selected template. This avoids collapsing two distinct user workflows into one restriction.
- `tests/v585-profession-ai-multi-template.test.mjs` now verifies both duplicate-source rejection for multi-template proposals and preservation of the existing same-template multi-proposal path.
- V591 adds a real Chromium browser test for female-only clone isolation, ordinary and erotic single-template AI preview routes, explicit proposed-only import, and distinct multi-template preview/import. The test is wired into the remediation acceptance workflow; its result is pending.
