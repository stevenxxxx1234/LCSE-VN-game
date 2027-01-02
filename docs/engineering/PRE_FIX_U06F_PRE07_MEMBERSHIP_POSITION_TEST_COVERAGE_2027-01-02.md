# PRE-FIX-U06F — PRE-07 membership and operational-position lifecycle test wiring

- Date: 2027-01-02
- Parent owner: U06 / PRE-R09; scope is acceptance coverage only, no production behavior change.
- Finding: twelve already-existing PRE-07 tests for employment/membership separation, B-layer five-tier membership policy and lifecycle, contribution receipts, C-layer five-tier position policy, attendance and service delivery were defined in `package.json` but were not invoked by `npm test` and were absent from the Windows acceptance preflight. Therefore those implementations could regress without either standard acceptance workflow detecting it.
- Tests wired into the aggregate and Windows preflight:
  - V413 employment/membership separation
  - V414 membership/employment read model
  - V415 appointments independent from membership
  - V416 five-tier membership advancement, retention and demotion rules
  - V417 membership policy configuration and validation
  - V418 membership application integration
  - V419 membership departure/suspension/termination lifecycle
  - V420 course-purchase contribution receipt and idempotency
  - V422 work-shift attendance contribution
  - V427 five-tier operational-position policy, management floor, separate skill tier and role projection
  - V428 position attendance receipt, promotion, replay/idempotency and retention
  - V436 professional-service contribution to membership and position records
- The scripts retain their own explicit TypeScript compilation and test-build setup; no test was rewritten or weakened. They are appended to `npm test` and added to Windows PRE browser-contract preflight.
- This closes the *test wiring omission* only. It does not by itself prove direct-entry atomic A/B/C approval (PRE-FIX-U06E), full browser persistence for every tier transition, or overall PRE-R09 closure.
- Code/test changes: `package.json` and `.github/workflows/prestage-windows-compatibility.yml`.
- Validation: Linux full acceptance run `53284101278` is still running against the pre-wiring package script; new aggregate and Windows runs are triggered by this commit and must pass before this subunit closes.
- Status: FIX COMMITTED; CI PENDING. PRE72-015 and PRE-R09 remain OPEN until the new Linux and Windows runs pass and remaining end-to-end requirements are closed.


- Corrected scope: only the five tests whose source guards use newline-delimited function boundaries were normalized (V413, V414, V415, V419, V420); other source readers use newline-insensitive token checks and were left unchanged.


## Current validation checkpoint

- Windows run `53287417254` passed TypeScript, Vite build and the full PRE browser-contract fixture step including V413–V436 after the CRLF normalization. Browser/SaveBundle/admission E2Es are still in progress.
- Linux full aggregate run `53287417256` is queued behind the earlier run `53284101278`; current full aggregate remains pending.


## Windows acceptance evidence — 2027-01-02

- Run: `53287417254`, commit `38c673a4bdd8187fb0ad40d9d66f879181a8b8bee6d9a22d48bf39fdddda4ecb`, conclusion SUCCESS.
- All V413/V414/V415/V416/V417/V418/V419/V420/V422/V427/V428/V436 PRE-07 tests passed on Windows after line-ending normalization.
- Windows Chromium production startup, interrupted-turn/IndexedDB recovery, initial technique bootstrap, ordinary story progression, SaveBundle export/import and 3,600-scene archive recovery, and U06D three-archetype approval all passed.
- Artifact `18461234178`, 8,155 bytes, SHA-256 `62c92f94021ca1ad4d3bbf7640753b3cbc5ed3dfea5cd3cc7a274135d20c8fe2` (summary + six browser logs).
