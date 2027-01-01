# PRE-FIX-REL-06 — PRE-11 integration inventory-store mock fidelity

- Owner: PRE-FIX-REL-06 (integration test harness correction).
- Evidence: CI run `53067520293` passed typecheck/build, the async mutation audit and source regression suite; after V574 corrected the insight reference validator, PRE-11 progressed into book issuance and failed with `TypeError: useInventoryStore.setState is not a function`.
- Root cause: the test mocked only `getState` for global, character and system inventory stores. Production `itemTransactionService.applyPlan` correctly uses each Zustand store's `setState` to commit the already validated container plan.
- Repair: add a shared mock state-patch helper and faithful `setState` implementations for all three inventory stores. This allows the real item transaction path and readback checks to run in the integration test.
- Scope: test harness + report + issue register only; no production item ownership or inventory transaction code changed.
- Acceptance: rerun the one-year cruise, full npm test, browser E2E and SaveBundle readback.
