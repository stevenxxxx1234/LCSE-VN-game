# PRE-V20.72.0 CI repair — V450 merged Character preview and persistence service

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent HEAD: `a84e0c8e1ee305d04034367febdf36953b2dc05dd3d9d2a2a49c155fe10f6701`
CI run: #764 `51711284975`.

## Failure

The immutable-baseline verification, full TypeScript check setup and dependency installation ran successfully, but `tsc --noEmit` reported duplicate imports for `Character`, `normalizeCharacterDisplayName` and `useCharacterStore`; it also reported a self-import of `preparePlayerJobInterviewerCharacterDrafts` from the same module where that function is already defined.

## Root cause

V450's persistence operation was appended to the existing V448 read-only candidate-preview module. The new function reused the module-local preview function but the initial patch retained a copy of its imports and mistakenly imported that local function from the same module.

## Repair

Consolidate the shared `AIConfig`/`Character` import, reuse the existing module-local `preparePlayerJobInterviewerCharacterDrafts`, and retain only the new non-duplicate dependencies for AI seed generation, world/application transaction and admission validation. No runtime rules or data contracts change.

## Verification

The latest blocking run is triggered by this source change. Full `tsc --noEmit` and production build must pass before V450 or any subsequent PRE-10 UI work can be considered verified.

## Status

`MODULE_IMPORT_BOUNDARY_CLEANED / CI_PENDING`; no PRE stage acceptance is implied.