# PRE-FIX-REL-07 — Run focused U03 suites before the long cruise

- Owner: PRE-FIX-REL-07 (test execution ordering).
- Change: order the aggregate suite as V552 book snapshot -> V573 initial grant -> PRE-11 one-year cruise.
- Rationale: both focused tests are fast, deterministic U03 contracts; running them before the long integration prevents the cruise from masking their results when it fails.
- No tests removed, skipped or weakened; the one-year cruise remains mandatory.
