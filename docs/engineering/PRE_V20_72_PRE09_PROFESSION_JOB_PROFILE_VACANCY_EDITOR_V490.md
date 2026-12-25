# PRE-09/V490 — Faction Vacancy Job Profile Binding Editor

## Unit identity

- Unit: `PRE-09/V490`
- Parent: `0698d4272dc1c6745a3a3409c761c28ebbaa36c1a4212c916f2f8bbb94ba6980`
- Branch: `feature/pre-01-02-technique-progression`

## Delivered

- Adds an optional Job Profile selector to the existing organization vacancy editor.
- Options come from the canonical versioned Job Profile library and pin both ID and exact version. Current non-retired definitions and a vacancy's already-pinned historical version remain visible for safe inspection.
- Only life-profession openings may bind a `life` track profile and only cultivation-profession openings may bind a `cultivation` track profile. Combat/technique/spirit/secret-art openings cannot use this path.
- Selecting “unbound” clears both fields and preserves the legacy vacancy path.
- Organization save validates each bound opening against the exact Job Profile and Profession Definition libraries. Known conflicts are rejected; UNKNOWN references remain explicit and are not silently converted to false.
- Draft/proposed profiles are marked as references only, not active hiring standards.

## Preserved boundaries

No changes to salary, vacancy capacity, active/closed status, skill/position tier, employer funds, five-tier organizational positions, A/B/C membership/enrollment semantics, NPC application status or employment contracts. This unit edits and validates only optional metadata references.

## Verification

Adds `test:v490-job-profile-vacancy-editor` for exact-version selection, legacy-unbound option, career-track filtering, non-profession opening exclusion and save-time cross-catalog validation.
