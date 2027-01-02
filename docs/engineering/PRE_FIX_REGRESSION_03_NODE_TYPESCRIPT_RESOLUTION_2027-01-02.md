# PRE-FIX-REGRESSION-03 — portable TypeScript resolution in V247 regression harness

- Date: 2027-01-02
- Parent issue: PRE72-024 (protected content-policy / setup regressions)
- Scope: test harness portability only; no production gameplay or policy semantics changed.
- Baseline: immutable PRE candidate remains `a5bd44879be467be25ecdf91e20d69b201fad806b712b432cc66a679b0ca9adf`; fix is on `audit/pre-v20.72-final-remediation-20270101`.

## Reproduction

Full Linux aggregate run `53263206358` passed the long PRE-11 real 1-year/10-year world-tick cruise (including 3,600 daily work shifts, social encounters, memory/timeline receipts, NPC learning and insight), V241, V242, V243, V244, V245, and global content-policy assertions. It then failed at `tests/v247-world-policy-and-setup-regression.test.mjs` before executing the remaining V247 setup-normalizer assertions:

```
Error: Cannot find module '/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript'
Require stack:
- tests/v247-world-policy-and-setup-regression.test.mjs
Node.js v22.23.5
```

The test had pinned a runner-specific global TypeScript installation path from an older Node image. The repository already installs TypeScript as a local devDependency and uses that version for `npm run typecheck` / build.

## Repair

- Replaced the absolute global path with `require('typescript')`, resolving the repository-pinned devDependency through Node's normal module resolution.
- Added `npm run test:v247-regression` to the fast Linux preflight and the full remediation workflow's preflight so the global content-policy / saved-template setup contract is tested before the long aggregate suite.
- Added the V247 test path to the fast workflow trigger list.
- No production source, dual-mode validator, content-ban rule, female-description rule, setup gameplay behavior, or saved-template semantics were changed.

## Acceptance

- Code/test commit: `b009a30fa64333f45774012e2cbfd8c396213d5c1ac0e27c336d5c537e98cea0`.
- Fast workflow wiring commit: `fab0507e9675219d3a142b45d17290d9034adfe9ddd5bb459d0217c21ed73885`.
- Full acceptance wiring commit: `700b43bfc1eaa80ade7838ddeecb85baece9eed05738d4818515bb7c63384d8c`.
- Status: FIX COMMITTED; fresh V247 focused preflight and full aggregate acceptance pending. PRE72-024 remains OPEN until the full protected-system suite and browser acceptance complete.

## Fresh focused validation

- Linux fast preflight run `53272422741`, code/test SHA `fab0507e9675219d3a142b45d17290d9034adfe9ddd5bb459d0217c21ed73885`: SUCCESS.
- The V247 regression printed: `V20.47 world policy, female-comparison scope, gender alias, early template preflight, and saved-template load regressions passed.`
- The same run passed TypeScript, production build, V241/V247/V245/V242/V432/V586/V587/V578 focused checks, 3,600-scene SaveBundle browser roundtrip, ordinary story progression and the U06D three-archetype browser flow.
- Windows and full aggregate validation are tracked separately; PRE72-024 remains OPEN until the current full acceptance run completes.


## Windows and full-workflow gate alignment

- Windows Chromium compatibility run `53272349902`, SHA `b009a30fa64333f45774012e2cbfd8c396213d5c1ac0e27c336d5c537e98cea0`: SUCCESS (Windows TypeScript/build and all configured browser compatibility paths).
- The full acceptance workflow's Windows-source comparison allowlist now permits only the additional fast-preflight workflow file as CI metadata, alongside docs and the full/Windows workflow files. It still rejects any production, test or configuration source changes after the Windows-tested SHA.
- Current full PRE acceptance run `53272583770` is queued behind an older full aggregate run; the old run's SHA predates this fix and must not be mistaken for current release acceptance.

