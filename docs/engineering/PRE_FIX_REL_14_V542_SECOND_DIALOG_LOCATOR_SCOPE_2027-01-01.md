# PRE-FIX-REL-14 — V542 second-dialog participant locator scope

- Date: 2027-01-01
- Scope: Playwright browser harness only.
- Evidence: Windows run #11 / `53152838462` passed TypeScript, production build, PRE contract fixtures, Chromium production startup, V547 organization panel, V537 eligibility UI, V539 cruise interruption rollback, and V540 source-bound salary acceptance.
- Failure: the subsequent V542 two-participant scene-dispatch harness repeated the same dialog-global substring locator pattern for auxiliary skills; the second participant label matched the first participant's text.
- Correction: scope each auxiliary checkbox locator to the corresponding participant `section`, matching the earlier V537 setup fix.
- No production UI, dual-mode, participant eligibility, skill-selection, dispatch, settlement, archive, or relationship logic changed.
- Status: test-only fix committed; new Linux and Windows workflows pending. Prior Windows run remains failed.
