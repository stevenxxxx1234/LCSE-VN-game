# PRE-FIX-REL-11 — Windows Chromium technique-picker row selection evidence

- Date: 2027-01-01
- Unit: PRE-FIX-REL-11
- Evidence: Windows 2022 Chromium run `53154577502` passed initial template creation, actual opening generation, the ordinary story action, authoritative world advancement and archive recovery checks, and initial technique bootstrap. It then timed out in the combined playable E2E at the unified faction technique picker while trying to click `选择此定义`.
- Investigation: `FactionScreen` intentionally mounts `TechniqueLibraryPanel` with `selectionMode`; the confirmation control is rendered only after a canonical definition row is selected. The previous browser test clicked a text node and immediately clicked the conditional confirmation button, without asserting the row-selection state.
- First attempted repair: the E2E was changed to target the containing definition-row button and wait for selected state. A fresh Windows run on that revision still failed because the row's selected class did not change. Therefore the locator-only change is NOT accepted as a fix; the issue remains open pending DOM/state diagnostics and a verified UI correction.
- Production application code unchanged. No technique identity/version, faction catalog, dual-mode, combat, relationship, content-policy, or save behavior changed.
- Follow-up diagnostics: the E2E now records the row's pre/post-click text, CSS class and disabled state, all matching buttons, confirmation-control presence and visible UI tail when selection does not occur. Diagnostic commits: `a17239d818c16dc20df14f498c6e10a442d9465ded82968aa6b3e2433ada72f0` and JS syntax correction `ac58ef94c65b187f9b3423de15324721a899aa4193bd86986fa73fbfe551e3ec`.
- Validation: pending new Windows browser diagnostics. This report does not claim PRE-stage acceptance.
