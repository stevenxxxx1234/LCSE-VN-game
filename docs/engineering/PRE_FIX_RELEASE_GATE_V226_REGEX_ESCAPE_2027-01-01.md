# PRE-FIX-REL-04 — Correct V226 regex literal escaping

- Owner: PRE-FIX-REL-04, immediate correction to PRE-FIX-REL-03.
- Evidence: CI run `53066294997` passed typecheck/build, the corrected async mutation audit, and preceding regression tests; V226 then failed because the regex literal contained doubled backslashes and therefore matched literal backslash characters.
- Repair: use proper single-backslash regex escapes and validate the expression against the exact current `services/actionHandler.ts` content.
- Scope: test + report + issue register only. Production code unchanged.
- Acceptance: rerun full suite and browser workflows.
