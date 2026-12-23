# NEXT ROUND PLAN — V20.65.70

## Proposed title

**V20.65.70 — Unified Domain Runtime Contract & Cross-Domain LCSE Foundation Closure**

## Sole baseline

`VN-Simulator-V20.65.60-Generic-Provenance-Policy-Registry-Candidate.zip`

## Why this is the final architecture round

V20.65.10–V20.65.30 established bounded open-domain structural computation, MetaLogic/Nmind/ThinkGraph, evidence replay, independent checking and the SIR candidate bridge. V20.65.40–V20.65.60 connected a first real domain slice (`profession.hire`) to Shadow, persisted provenance and trusted policy selection. Do not reimplement those systems.

The remaining gap is not another generic graph or another profession-only patch. It is one stable application-facing domain-operation contract that every future world capability can implement without changing the kernel. This is the last planned LCSE foundation round before progressing down the roadmap to V20.66 numeric/attribute/growth, V20.67 item/ability/crafting, V20.68 combat, V20.69 economy/time and later world/NPC/map stages.

## P0 — Freeze a universal domain-operation contract

Create one versioned domain-operation descriptor/registry, layered on (not replacing) the existing structure snapshot, adapter, GoalContract, EventTask, TransitionSpecification, RuleProtocol, EvidenceGraph, SIR, Permit, GameCommand, transaction, DomainEvent, readback and persisted-provenance contracts.

Every runnable operation must identify:

1. `domainId`, `operationType`, operation schema version, Adapter version and policy version;
2. typed structure types and `P_id` identity contract references;
3. the scope/precision boundary and applicable `P_exec` / `P_task` obligations;
4. authoritative source and owner for each fact (not projection/UI/AI output);
5. typed relationship endpoint identity and relation/cardinality constraints where applicable;
6. command type, actor/target, idempotency identity and expected world/entity versions;
7. transaction grouping, affected entities/domains and emitted event contract;
8. one-to-one mapping between each required Goal expected fact and authoritative readback observation;
9. explicit missing/unknown/conflict/stale/unavailable behavior and invalidation conditions;
10. evaluator/ruleset/schema/test-set references and lifecycle/retirement policy.

A descriptor missing a required authority, identity, command, transaction or readback field must remain `DRAFT` / `UNREGISTERED`; it cannot be promoted into a runnable Adapter by default values.

## P0 — Complete the 17-family crosswalk honestly

For every existing capability family in `capabilityCatalog.ts`—profession, character, inventory, ability, commerce, economy, production, territory-map, NPC autonomy, combat, organization, social relationship, world simulation, resource management, crafting, transport and quest narrative—record source-backed readiness for:

- current Adapter / operation;
- authoritative source and owner;
- stable structure identity / version contract;
- existing GameCommand or mutation boundary;
- transaction/event semantics;
- authoritative readback / projection boundary;
- policy registration status and required missing evidence.

Only `profession.hire` may be labelled registered unless another operation is proven against source. Do not bulk-register the 16 remaining families, invent fake adapters, or treat all existing commands as automatically LCSE-complete. Select one additional domain for a read-only Shadow slice only if the source and end-to-end authority chain can be fully demonstrated; otherwise leave it unregistered with a precise blocker.

## P0 — Positive runtime closure

Extend the V308 harness to carry a complete frozen persisted Run through the production resolver wrapper (not only the generic coordinator), using actual `useLcseRuntimeStore`, `useTurnHistoryStore`, DomainEvent Journal and IndexedDB reader. Prefer the actual installed Zustand package when it can be resolved. Use a real browser/IndexedDB session only when available; otherwise record the exact deterministic-test limitation and do not call it browser E2E.

Required checks: success fixture; missing Run; duplicate Run ID; tombstone; absent database; unsupported schema; corrupt Journal; pending Journal writes; concurrent Store mutation; stale hydration; policy retirement; and zero mutation/Permit/execute calls.

## P1 — LCSE semantic-conformance matrix

Use existing operators, scopes and evidence states as-is. Add cross-domain conformance tests that show the same generic contracts can represent:

- a single structure and `P(S)`;
- multi-structure relationships and their independent constraints `R(Sn)`;
- open-world observations with temporary/local boundaries and explicit invalidation;
- distinct identity, execution and task obligations (`P_id`, `P_exec`, `P_task`);
- four-valued evidence including `UNKNOWN` and `CONFLICT`;
- time/effective-time and source-version changes;
- candidate planning vs authorized execution vs post-execution readback.

Do not claim a universal proof for arbitrary infinite/open structures. Keep finite, bounded and explicitly scoped verification claims.

## P1 — Freeze architecture and hand off to the content/domain roadmap

After the cross-domain contract, readiness matrix, positive runtime fixture and regression set pass:

1. mark the LCSE foundation stable and avoid further foundational churn;
2. document exactly which operations are runnable and which remain drafts;
3. update the following V20.66.0 plan to use the V20.65.70 package as its sole baseline;
4. proceed to deterministic numeric/attribute/growth rules using existing `numericRulePack` and golden vectors, preserving the existing 12-tier EP cap and game balance unless a separate formal rule decision authorizes change.

## Protected boundaries

- No change to the existing dual-mode rules or current game flow.
- No rewrite of relationship identity/cardinality semantics, combat, salary/payroll, inventory ownership, save migration or NPC scheduling.
- No AI/LLM authority over world facts or direct Store writes.
- No change to the existing GameCommand/transaction/event/readback authority boundary.
- No production-write promotion from Shadow or replay.
- No Vite investigation as a blocker.
- No repetition of V302/V303/V304/V305 work unless a reproducible defect is found.

## Acceptance gate

V20.65.70 may close the architecture phase only when the generic operation contract is enforced by the registry, all 17 capability families have source-backed readiness rows, the `profession.hire` policy is pinned to its actual shared Adapter version, the production resolver wrapper passes a positive persisted fixture, protected game mechanisms remain unchanged, and the individual regression scripts pass. Any unavailable browser/Windows runtime evidence must remain explicitly unverified.


## Completion record — V20.65.70

Status: **implemented as a bounded universal foundation candidate**. The application-facing contract, trusted registry, shared structural/meta-logic kernel, 10-operator catalog, 17-domain readiness crosswalk, actual profession.hire Shadow bridge and positive persisted provenance wrapper are included in the delivered package.

Evidence: 118/118 individual `test:*` scripts pass after the two relationship source-guard crosswalk corrections were applied and re-run; strict TypeScript compilation of the new LCSE kernel passes; 30/30 protected game mechanism files are unchanged. ZIP and independent extraction verification are recorded in the final acceptance package.

Boundary: only `profession.hire` is registered as `SHADOW_ONLY`; 16 other capability families are source-mapped but remain `UNREGISTERED`. Browser/real Zustand/IndexedDB E2E, Windows launch, full app build and production writes were not run. The generic foundation is reusable and wired to one real read-only vertical slice; this is not a claim that all 17 domain adapters or every game feature are already implemented.

Next step: proceed to `V20.66.0` using `NEXT-ROUND-PLAN-V20.66.0.md`; do not repeat the V20.65 computation/registry foundation unless a reproducible defect appears.
