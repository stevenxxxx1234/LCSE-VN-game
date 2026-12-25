# PRE-V20.72.0 CI repair — V444 targeted compile boundary

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent checkpoint: `44bdbcc703ccea728b4a17675c9d0eb4d8fdefc6109751c97cfa01dbbbe5854e`

## Failure observed

Run `51702162869` completed the full project TypeScript check and Vite production build, passed the V441 and V443 suites, then failed in the V444 targeted test command while compiling the production service as an additional CommonJS root. The compiler traversed the service's transitive store/UI-provider dependency graph and rejected existing `import.meta.env` usage in `services/geminiProvider.ts` and `services/ttsService.ts` under the targeted `--module commonjs` setting.

## Harness/source ownership analysis

The V444 test itself explicitly loads `services/factionCohortMaterializationService.ts` by reading the source and calling TypeScript's `transpileModule` with CommonJS output. It then evaluates that one transpiled service module with `Module._load` stubs for its authoritative stores and domain dependencies. The test does not consume a `.test-build/services/factionCohortMaterializationService.js` artifact.

The production service is already covered by the workflow's successful full-project TypeScript check and production build. Adding it as a separate root to the narrow CommonJS compile duplicates the transpilation path, unnecessarily pulls in unrelated browser-only provider modules, and conflicts with their existing ESM `import.meta.env` contract.

## Change

Only the redundant `services/factionCohortMaterializationService.ts` input was removed from `test:v444-member-cohort-materialization`'s targeted `tsc` root list. The focused compile continues to compile the domain model/rules modules required by the test. The test continues to transpile and execute the actual V444 service source through its existing loader and mocked dependencies.

No production source, domain checks, store authority, transaction/rollback behavior, save model, permissions, dual-mode logic, relationships, or content policy was changed.

## Verification required

The full blocking PRE-01/02 workflow must run on the exact new HEAD. Required evidence includes:
- Full TypeScript check and Vite production build.
- V441 aggregate MemberCohort/UnitTemplate/UnitCohort tests.
- V443 same-person joint-profile selector tests.
- V444 actual service-source execution, membership/appointment readback, idempotency and cross-store rollback tests.
- V445 read-only UnitCohort UI gate.
- Existing NPC, two-mode, content-policy, relationship, persistence and archive regression gates.

## Status

`V444_TEST_HARNESS_COMPILE_BOUNDARY_CORRECTED / CI_PENDING`.

This repair does not declare V444 accepted, does not complete PRE-07, and does not accept the V20.72.0 preparatory stage.
