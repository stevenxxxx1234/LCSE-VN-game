# PRE-FIX-REGRESSION-09 — portable TypeScript resolution in V249 video-template harness

- Date: 2027-01-02
- Parent issue: PRE72-024 (protected dual-mode / video / global content-policy regression coverage)
- Scope: test harness portability only; no production gameplay, video rotation, mode, content-policy, or narrative behavior changed.
- Immutable candidate baseline remains `a5bd44879be467be25ecdf91e20d69b201fad806b712b432cc66a679b0ca9adf`; this repair is isolated on `audit/pre-v20.72-final-remediation-20270101`.

## Reproduction

Full remediation run `53275052233` at source SHA `047cafeaf0382b912248a3208746903b1ca6c1dbce61b0c67a4ac5145ca21d10` passed TypeScript, production build, the earlier V241/V247/V245/V242/V432/V586/V587 gates, and all aggregate regressions through V247. It then failed in `tests/v249-target-video-template-regression.test.mjs` before executing its V249 state-machine assertions:

```
Error: Cannot find module '/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript/lib/typescript.js'
Require stack:
- tests/v249-target-video-template-regression.test.mjs
Node.js v22.23.5
```

The harness pinned a runner-image-specific global TypeScript path. The project already installs TypeScript as a local dependency and runs the same compiler for typecheck/build. This is a test-environment portability defect, not evidence of a V249 gameplay regression.

## Repair

- Replaced the absolute global import with `require('typescript')`, resolved from the repository's installed dependency using the existing `createRequire(import.meta.url)` handle.
- Preserved the V249 executable playback state-machine test and all of its assertions; only compiler module resolution changed.
- No production source, video state machine, interaction/dual-mode dispatch, story progression, content policy, or save format changed.
- This is distinct from PRE-FIX-REGRESSION-03, which repaired the same class of hard-coded runner path in V247; V249 contained a second independent occurrence.

## Validation

- Test commit: `2d6b8bb6d558f5aa10b21c45438b1f357be51f3b4f81910b2d608a175b06e2f0`.
- Full Linux remediation acceptance run: `53284101278` (started against this exact commit; result pending at report creation).
- Windows 2022 compatibility run `53284101289`, tested SHA `2d6b8bb6d558f5aa10b21c45438b1f357be51f3b4f81910b2d608a175b06e2f0`: SUCCESS. Windows typecheck/build, production startup, interrupted-turn/IndexedDB recovery, opening technique bootstrap, real UI opening and ordinary story-turn progression, SaveBundle export/import + 3,600-scene archive recovery, and all three A/B/C admission archetypes passed. Artifact `18460452519` (summary-only Windows compatibility evidence; SHA-256 `ab1c391b6048b065aae8aa067e89e9952d0023543e041b28caf5387eebd4940b`).
- Linux full remediation run `53284101278` at the same code SHA is still executing the full existing regression suite; V249 focused execution is included in the full `npm test` aggregate path (not the shorter fast preflight), and the final result remains pending.
- Status: FIX COMMITTED; Windows browser compatibility PASS; close only after Linux full aggregate suite, U03, protected dual-mode/content-policy gates, and Linux browser acceptance pass on the reconciled candidate SHA. PRE72-024 and overall PRE delivery remain OPEN.


## Windows diagnostic-retention rerun

- CI workflow-only commit: `bec176fc91a8b65e4ed96f5d6a638b2fa461305de2159774e4c86867bfeee1e3`; it changes the Windows compatibility workflow to tee each real Chromium run into a retained log and upload all six browser diagnostics.
- Windows run `53285367553`: SUCCESS on workflow SHA `bec176f...` (application/test source remains the same tested `2d6b8bb...`). It passed all focused PRE candidate checks, typecheck/build, production startup, IndexedDB interruption recovery, initial technique bootstrap, real opening/story turn, 3,600-scene SaveBundle export/import and archive recovery, and the three A/B/C admission archetypes.
- Evidence artifact `18461560105`, 8,152 bytes, SHA-256 `05019c06443c6c88a53c52369c7bf2145a5d4906508960716b8222143d4e826d`; it contains the Windows summary and six browser logs.
