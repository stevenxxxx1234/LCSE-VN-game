# Next Round Plan — V20.65.50: Trusted Readback Provenance & Live-Store Shadow Validation

## Sole baseline

`VN-Simulator-V20.65.40-Profession-Hire-Shadow-Candidate.zip`

Before editing, verify this exact archive hash/CRC, rerun its complete test suite, review V20.65.40 acceptance/diff/protected hashes and the LCSE roadmap plus four technical references. Do not repeat MetaLogic/Nmind/ThinkGraph, evidence/checker/bridge or profession pure-evaluator work unless a demonstrable defect requires a narrow correction.

## Why this is the next step

V20.65.40 accounts for all 33 profession.hire Transition predicates (24 pre-commit evaluated, 9 deferred), but it has no authenticated persisted receipt/readback provenance resolver and has not run its Zustand-bound wrapper in an isolated live Store harness. Without those two pieces, the first profession vertical slice is not yet a complete end-to-end verified contract.

## P0 — trusted committed artifact provenance

1. Trace the existing LCSE runtime persistence/ledger, transaction receipt, DomainEvent journal and authoritative readback creation paths.
2. Define a resolver that looks up an already-persisted artifact by stable run/receipt identifier and verifies its canonical payload, operation identity, world/entity versions, transaction status, expected predicates and provenance chain.
3. Never accept a caller-supplied origin label, copied JSON or newly fabricated receipt as provenance.
4. If no persisted artifact exists or lookup is unavailable, retain `NOT_PERFORMED` / `UNRESOLVED` and do not invent success.
5. Verify `validateCommittedReadback` and Goal result verification only after provenance has independently passed.

## P0 — isolated real Store/Adapter shadow harness

1. Build an isolated deterministic Zustand Store fixture using the real store shape and current production `professionHireLcseAdapter`.
2. Run only `createContracts`, `prepare`, `independentCheck`; instrument and assert that `execute`, Permit, recovery, GameCommand, transaction and writer calls remain zero.
3. Run the same frozen inputs through the pure profession evaluator and compare every RuleProtocol/EvidenceGraph predicate.
4. Include source drift between adapter stages, stale world/entity version, duplicate/missing IDs, payroll edge cases, schedule invalidity, UNKNOWN and CONFLICT evidence.
5. Do not use the live production game state and do not execute a hire.

## P1 — complete deferred predicate validation

- Bind the nine deferred predicates to the actual persisted receipt/readback observation types and the existing transaction/event sources.
- Preserve forbidden-outcome negative polarity.
- Ensure absence of an event, missing readback or missing observation remains UNKNOWN rather than FALSE.
- Keep P_id/P_exec/P_task independent; P_task and postconditions must be proved only after authoritative readback.

## P1 — audit and recovery semantics

- Verify duplicate receipt identifiers, retry/recovery paths, stale artifacts, rollback receipts, partially committed states and conflicting authoritative observations.
- Define invalidation conditions for changed rule versions, evaluator versions, world/entity versions and contract scope.

## P2 — next domain readiness

Only after profession.hire has complete trusted readback and deterministic isolated Adapter Shadow verification, assess read-only Character/Inventory adapters. Relationship domain is separate because its lifecycle, directionality, identity and cardinality protections require its own contract. No generic adapter rollout by copying profession schemas.

## Non-goals / preserved boundaries

- No production write or ThinkGraph execution integration.
- No modification to `FactionScreen`, `hireCharacterViaLcse`, `hireCharacterToFaction`, `professionalService`, payroll policy, game flow or dual-mode rules.
- No V20.66 numeric/growth stage yet.
- No Vite investigation as a blocker.

## Acceptance criteria

- A trusted persisted-artifact resolver validates provenance, not caller claims.
- At least one real-shape isolated Store fixture exercises the actual adapter's three readonly methods without any write call.
- All 33 predicates are explicitly evaluated or correctly deferred; deferred predicates resolve only from valid authoritative readback.
- Differential rule outcomes match on valid/invalid/unknown/conflicting fixtures.
- All baseline and new tests pass; protected game mechanism hashes remain unchanged; final archive passes independent extraction and regression.
