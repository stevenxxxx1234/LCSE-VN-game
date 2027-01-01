# PRE-FIX-REL-12 — Windows Chromium strict locator correction

- Date: 2027-01-01
- Scope: browser test harness only; no production UI or game-rule change.
- Failure: Windows 2022 run #9 / `53152236704` passed TypeScript, production build, PRE browser contract fixtures, Chromium production startup, and Chromium installation. It failed in `tests/browser/prestage-turn-recovery.mjs:94` because a dialog-global text locator for the first participant's technique label also matched the second participant's label (the second name contains the first as a substring).
- Correction: scope the two participants' technique checkbox locators to their own `section` before matching label text. This preserves the production UI and verifies each participant's independent selection state without ambiguous strict-mode matches.
- Protected behavior: dual-cultivation eligibility, two-participant dispatch, per-participant skill IDs, target selection, duration validation, settlement, archive persistence and story/erotic mode rules are unchanged.
- Validation: fresh Linux and Windows acceptance workflows are triggered by the test-only change. This report does not claim Windows acceptance until the real Chromium flow and all remaining Windows steps pass.
