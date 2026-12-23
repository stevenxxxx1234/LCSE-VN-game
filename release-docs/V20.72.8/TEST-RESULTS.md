# V20.72.8 Test Results

## Passed

- `npm run test:speech-config`
  - speech preference catalog
  - provider adapter (Fish native vs unchanged OpenAI-compatible request)
  - speech status transitions
  - speech UI/provider/timeout source guards
  - Fish proxy agent and timeout guards
  - exact 13,999 / 14,000 / 14,001 UTF-8 timeout boundaries, Unicode byte accounting and serial queue recovery
  - manual erotic speech regeneration guards
- `npm run test:v241-regression`
- `npm run test:v243-regression` (both constituent tests)
- `npm run test:v245-regression`
- `npm run test:v239-ui-regressions`
- `npm run test:v242-launcher`
- `npm run test:v252-authoritative-version-guard`
- `npm run test:v359-scene-timeline-retention-commit`
- `npm run test:v360-spirit-progression`
- `npm run test:v361-v724-followup-root-fixes`
- `npm run test:v362-incremental-text-preservation` (both constituent tests)
- `npm run test:v363-startup-recovery-safety`
- `npm run test:v221-await-context` — 285 TS/TSX files scanned; 0 async-context violations.
- Independent TypeScript/TSX syntax transpile scan — 284 source files; 0 syntax diagnostics.

## Source/package comparison

Compared against the exact V20.72.7 archive:

- Baseline files: 1,170
- Final source files before release documentation: 1,182
- Existing files modified: 10
- New files: 12
- Removed files: 0
- Core transaction, save, dual-mode validator, world rules, relationship rules and save-schema files listed in the protected hash manifest remain byte-identical.

## Not verified (do not treat as passed)

- Full `npm run typecheck`: blocked because this extracted environment does not have installed `vite/client` type definitions (`TS2688`).
- `npm run build`: blocked because Vite is not installed in this environment (`vite: not found`).
- No real Fish Audio or SiliconFlow account request was sent.
- No Windows launcher/browser end-to-end session was available. The Fish Vite proxy applies to the Vite source-install runtime; static hosting requires its own server-side Fish proxy.

Therefore this package has passed focused source-level, unit and regression checks. It is not represented as a browser/Windows production-certified build or as a live provider connectivity test.
