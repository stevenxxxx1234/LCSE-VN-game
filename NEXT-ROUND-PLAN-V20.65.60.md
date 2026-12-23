# NEXT ROUND PLAN — V20.65.60

## Proposed title

**V20.65.60 — Generic Provenance Policy Registry & Multi-Domain Shadow Contracts**

## Sole baseline

`VN-Simulator-V20.65.50-Persisted-Provenance-Resolver-Candidate.zip`

## Why this is next

V20.65.50 established a domain-neutral persisted-provenance contract and resolver, with `profession.hire` as its first concrete policy. However, the runtime Zustand/IndexedDB wrapper was not executed in a live browser or a real isolated Zustand fixture. This is an explicit unclosed P0 acceptance item; V20.65.60 must close it before the profession vertical slice is called runtime-verified.

The next stage must not repeat MetaLogic/Nmind/ThinkGraph, V304 bridge or V305 profession pure-evaluator work. It should complete the runtime read-only evidence boundary and then make policy selection versioned and extensible beyond one domain.

## P0 — Real isolated Store/Adapter/IndexedDB harness (first priority)

1. Provide a deterministic harness using the actual Zustand store modules/contracts and the real `professionHireLcseAdapter` read-only stages.
2. Execute only `createContracts`, `prepare` and `independentCheck`; instrument `execute`, Permit, recovery, GameCommand, transaction and writer entrypoints and assert zero calls.
3. Exercise `captureLiveProfessionHireShadow` and the persisted provenance runtime resolver with isolated hydrated Store state; do not use the user's live game save.
4. Verify the one-transaction IndexedDB read, persisted envelope checks, tombstone handling, memory/persisted comparison and concurrent mutation rejection.
5. Exercise missing DB, schema mismatch, corrupt journal, pending journal write, persistence quota/error and stale hydration states.
6. No live hire, no save mutation, and no write promotion.

## P0 — Trusted policy registry

1. Introduce a versioned registry keyed by `operationType` and `policyVersion`.
2. Resolve policies only from trusted application registration; never accept an arbitrary caller-authored policy as proof authority.
3. Reject unregistered operations, duplicate registrations, incompatible policy versions and ambiguous match rules.
4. Preserve policy ownership and lifecycle, including explicit retirement and migration behavior.
5. Keep `profession.hire` as the first registered policy, with unchanged command identity and readback mapping.

## P1 — Provenance policy completeness

1. Add property/adversarial tests for parameter sanitization/truncation, command retry identity, duplicate event attempts, transaction event grouping, pruned snapshots and historical EventTask versions.
2. Validate that every Goal expected fact has exactly one operation-policy mapping and exactly one matching authoritative readback observation.
3. Keep source-version rules explicit for entity mutations, world reports, aggregate versions and future multi-entity operations.
4. Add policy compatibility versions so schema evolution cannot silently reinterpret old Runs.
5. Preserve the distinction between local cross-record consistency and cryptographic authenticity; do not claim browser-local IndexedDB is tamper-proof.

## P1 — Multi-domain architecture preparation

1. Map the generic policy/registry contract against all 17 capability families in the existing capability catalog: profession, character, inventory, ability, commerce, economy, production, territory-map, NPC autonomy, combat, organization, social relationship, world simulation, resource management, crafting, transport and quest narrative.
2. For each family, record whether it has an existing adapter, authoritative state source, identity contract, command boundary, transaction semantics and readback source. Unknown/unimplemented capabilities remain explicitly unregistered.
3. Choose one additional read-only domain only when its current schemas and authoritative mutation/readback flow are fully understood. Character identity or inventory ownership are candidates; relationship graphs require their own directional identity/cardinality contracts.
4. Do not claim that a capability catalog entry means a production adapter exists.

## P2 — Wider Shadow readiness

1. Reuse the generic policy registry and provenance reports in an offline Shadow comparison harness.
2. Keep candidate results separate from Permit and production execution.
3. Require Offline Replay, adversarial tests, source-version drift tests and explicit domain-owner review before any Canary/write path is considered.

## Protected boundaries

- No changes to dual-mode rules, existing game flow, relationship semantics, combat, salary, inventory ownership, save migration or NPC scheduler.
- No new production writes and no bypass of GameCommand/Transaction/Readback.
- No Vite investigation as a blocker.
- No V20.66 transition until the real isolated Store/Adapter harness and trusted policy registry are accepted.
