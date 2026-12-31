# PRE-FIX-U06 / V566 — Protagonist-only admission and venue employment path

- Added a service-level player identity guard to submitFactionAdmissionApplication. A non-protagonist/NPC cannot create an explicit A/B/C application command even if a caller bypasses the UI.
- The C-layer UI now labels direct job application as protagonist-only and explicitly states that it does not bypass skill tier, position tier, interview, salary or employer-funding checks.
- Direct C-layer application does not require prior B-layer membership. A/B identities are never inferred; the applicant must explicitly select the relevant territorial/member dimensions and obtain approval.
- Added archetype plan coverage: territorial issuer exposes A/B/C; member organization exposes B/C without territorial identity; employment-only bar/venue exposes C only, with no fictitious A/B layer.
- Verified the existing LCSE profession hire entry already rejects non-protagonist character IDs; retained it unchanged.
- Updated V432 submission test and added it to the aggregate test chain. Full CI/browser review workflow pending.