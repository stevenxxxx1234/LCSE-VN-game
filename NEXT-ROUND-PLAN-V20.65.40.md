# Next round plan — V20.65.40: Profession Evaluator & Adapter Shadow Integration

## Sole baseline

`VN-Simulator-V20.65.30-ThinkGraph-Proof-Replay-Bridge-Candidate.zip`

Before editing, verify the V20.65.30 archive SHA/CRC, run the complete current suite, compare all 30 protected mechanism hashes, and inspect V20.65.30 acceptance/architecture plus the four LCSE technical documents. Do not repeat the V20.65.20 MetaLogic/Nmind/ThinkGraph contract work or the V20.65.30 evidence/checker/bridge work unless a proven defect requires a targeted correction.

## Precise goal

Complete the first real, read-only domain vertical slice by binding the new computation bridge to actual frozen outputs of the existing `profession.hire` LCSE adapter, while preserving the current hire entrypoint and all business rules.

## Planned work

1. **Adapter capture contract** — design a read-only capture path around the existing `professionHireLcseAdapter.createContracts`, `prepare` and `independentCheck` outputs. It must never call `execute`, `readback` after a live write, Permit issue/consume or any write service during Shadow mode.
2. **Pure profession.hire evaluator** — define an immutable input from the frozen `HireState`/CanonicalStructureSnapshot, derive rule predicates with existing `validateProfessionRoleSkill`, `validateFactionJobOpening`, payroll and schedule rules, and bind evaluator/version/source refs. Differentially compare with existing adapter rule outputs before adoption. Do not alter `hireCharacterToFaction` behavior.
3. **Complete predicate mapping** — map every required PRECONDITION, P_ID, P_EXEC and P_TASK predicate, plus FORBIDDEN_OUTCOME polarity and postcondition/readback predicates. Negative evidence must be represented explicitly; absence of a positive observation cannot be treated as proof of a forbidden outcome not occurring.
4. **Readback fixture verification** — accept an existing frozen committed receipt/readback fixture and re-run `validateCommittedReadback` plus Goal result verification. Report `NOT_PERFORMED` when no real readback artifact exists; never fabricate a receipt or call a live mutation to create one.
5. **Independent evaluator differential** — compare pure evaluator result, existing RuleProtocol/EvidenceGraph, independently checked ThinkGraph evidence and SIR candidate across version-pinned fixtures. Include stale world version, changed entity version, unresolved evidence, contradictory evidence and partial output cases.
6. **Production-flow isolation** — source guards prove `FactionScreen` and `hireCharacterViaLcse` paths are unchanged and the Shadow entrypoint has no mutation imports. Do not route actual hire execution through ThinkGraph in this phase.
7. **Only after the profession slice is complete**, plan read-only adapters for character, inventory and relationship domains; keep their authority and lifecycle rules separate.

## Acceptance criteria

- Frozen outputs are produced by the existing profession.hire adapter without invoking execute.
- Evaluator outputs are deterministic and versioned; differential tests match the existing rule path for valid/invalid/unknown cases.
- All required Transition predicate coverage is explicit; partial coverage always blocks promotion.
- Readback is independently validated only when a real frozen receipt/readback artifact is supplied.
- No changes to gameplay logic, dual modes, UI, save schema, transaction path, GameCommand path or authoritative write boundary.
- Complete regression suite passes, protected mechanism hashes remain unchanged, extracted archive tests pass.

## Deferred

No production executor integration, no automatic write authority for ThinkGraph, no general all-domain evaluator framework, no V20.66 numeric/growth stage. V20.65.40 remains read-only.
