# Next round: V20.65.30 — ThinkGraph Proof/Replay and Game Contract Bridge

## Sole baseline

Use only `VN-Simulator-V20.65.20-ThinkGraph-Nmind-Candidate.zip`. Verify archive hash/CRC, read V20.65.20 acceptance/architecture/next plan, rerun all current tests and protected-file hashes before editing. Do not return to V20.65.0 or repeat V20.65.10 scope work.

## Goal

Complete the second architecture round by binding the pure ThinkGraph/Nmind planning output to existing game LCSE contracts without opening a new production write path.

## Planned work

1. Add immutable computation/evidence bundle: graph version, node/evaluator versions, input structure versions, StructuralComputationScope version, MetaLogic obligations, branch decisions, iteration counters, budget consumption, trace refs and invalidation causes.
2. Bind graph result contracts to GoalContract goal/version, EventTask ID/version and TransitionSpecification ID/version through explicit references and semantic mapping; do not merge their DAG/state machines.
3. Define an explicit compiler boundary from validated computation result to SIR candidate; reject missing/ambiguous command mapping and keep computation result distinct from executable authority.
4. Add a separately implemented checker that independently re-derives graph/type/dependency/merge and result-correspondence checks rather than calling the same validator implementation.
5. Add deterministic replay fixtures and differential/property tests: graph version stability, scope invalidation, branch/merge replay, cancellation/failure, iteration budget exhaustion, typed multi-structure relations, evaluator-version drift and stale input versions.
6. Shadow/Replay against the existing `profession.hire` vertical slice using frozen snapshots. Compare candidate computation result to existing authoritative adapter and readback; do not add a second production adapter or new write entry.
7. Preserve all existing gameplay and persistence mechanisms; add no save schema changes unless a separate migration review proves necessary.

## Do not

- Do not alter dual-mode rules, relationship semantics, combat, item ownership, profession/hire business rules, scheduler, save migration or UI.
- Do not allow LLM output to serve as deterministic evaluator, proof, evidence or authorization.
- Do not let ThinkGraph write stores, issue GameCommands or bypass Permit/Checker/Transaction/Readback.
- Do not claim real parallel execution merely because independent layers are identified.
- Do not enter V20.66 until the V20.65.30 bridge, independent checker and shadow/replay acceptance criteria are met.

## Acceptance

- Proof/evidence bundle is version-bound and replay-stable.
- Independent checker does not reuse the production validator's decision path.
- Goal/Event/Transition/SIR references preserve separate semantics and explicit mapping.
- Stale versions and unresolved/contradictory evidence fail closed.
- `profession.hire` shadow/replay demonstrates no divergence in authoritative writes or readback.
- Full existing suite plus new tests pass; protected mechanism hashes remain unchanged.
