# PRE-09/RES-07-D — Physical Tool evidence at Course enrollment

## Unit boundary
RES-07-D connects the existing RES-07 physical Tool binding ledger to the existing authoritative Profession Course Offering enrollment boundary. It does not create a second Course runtime or infer Facility access.

## Delivered
- When a Course Definition declares requiredToolIds, enrollment now resolves physical Tool evidence from the current WorldStore Tool catalog, binding ledger and authoritative global inventory ownership graph.
- A missing bound item or missing binding source remains UNKNOWN and cannot commit enrollment.
- A bound item owned by a different Character resolves as not owned and the existing Course eligibility rules return BLOCKED.
- Only a currently owned, fingerprint-matching physical item bound to the exact active Tool Definition version satisfies ownedToolIds.
- The authoritative enrollment service re-runs the same evidence resolution during transaction preparation; caller-provided evidence is not trusted.
- Courses with no required tools retain their existing behavior. Facility access remains UNKNOWN until a Character-bound access evidence source is implemented.

## Verification
- Extended tests/v514-profession-course-offering-service.test.mjs to cover missing Tool instance (UNKNOWN/no mutation), another Character's bound item (BLOCKED/no mutation), and applicant-owned bound Tool (ENROLLED with exact ownedToolIds).
- Existing V514-03 service workflow gate runs this regression together with Course instructor, Book and transaction checks.

## Remaining work
RES-07 still needs player-facing binding controls and complete NPC acquisition/use workflows. PRE-09 Facility access and facility/tool-kind evidence are separate remaining work. PRE-09 and the pre-V20.72 stage remain open.
