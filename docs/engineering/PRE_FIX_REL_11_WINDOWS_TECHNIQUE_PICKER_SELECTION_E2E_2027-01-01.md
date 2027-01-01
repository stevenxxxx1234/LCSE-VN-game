# PRE-FIX-REL-11 — Windows Chromium technique-picker row selection evidence

- Date: 2027-01-01
- Unit: PRE-FIX-REL-11
- Evidence: Windows 2022 Chromium run `53154577502` passed initial template creation, actual opening generation, the ordinary story action, authoritative world advancement and archive recovery checks, and initial technique bootstrap. It then timed out in the combined playable E2E at the unified faction technique picker while trying to click `选择此定义`.
- Investigation: `FactionScreen` intentionally mounts `TechniqueLibraryPanel` with `selectionMode`; the confirmation control is rendered only after a canonical definition row is selected. The previous browser test clicked a text node and immediately clicked the conditional confirmation button, without asserting the row-selection state.
- Repair: browser acceptance now targets the actual containing definition-row button, waits for its selected-state class, waits for the conditional confirmation control to become visible, and only then confirms. This tightens the UI contract instead of bypassing the picker or mutating state directly.
- Production application code unchanged. No technique identity/version, faction catalog, dual-mode, combat, relationship, content-policy, or save behavior changed.
- Validation: pending new Linux and Windows browser runs. This report does not claim PRE-stage acceptance.
