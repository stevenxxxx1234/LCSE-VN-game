# PRE-FIX-REL-01 — Release identity assertion correction

- Owner: PRE-FIX-REL-01 (release verification harness; no overlap with U02 feature work).
- Triggering commit: `c91dfc801e2e2babd4e485bc037ffe1edeea65d89673ad53524f392fd4285ac6`.
- Failed workflow: `53057792567`, job `164295148599`.
- Evidence: full TypeScript check and production build passed; the aggregate suite stopped at `tests/v220-p1-write-boundary.test.mjs:150`.
- Root cause: a dynamically assembled regular expression escaped dots in the package version but did not escape the literal plus sign in `20.73.72+4`. The source version and package version were equal; the test incorrectly treated `+` as a regex quantifier.
- Correction: replace the fragile regex assertion with an exact literal substring assertion for `APP_VERSION = '<package version>'`. The preceding exact package/version equality assertion remains.
- Scope: test harness only. No production runtime, game rules, data model, dual-mode behavior, content policy or baseline source changed.
- Acceptance: must rerun the complete CI pipeline; this correction is not itself a release acceptance.
