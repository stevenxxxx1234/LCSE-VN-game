# Next Round Plan — V20.61.17

## Sole baseline

Use only `VN-Simulator-V20.61.16-Relationship-Evidence-Scope-Candidate.zip` from `/游戏更新与制作/`. Verify SHA-256, ZIP CRC and exact extracted member hashes before edits. Re-read this round’s handoff/audits, the complete LCSE roadmap and the other three LCSE technical documents before modifying code.

## Roadmap position

Remain in V20.61 Relation Graph authority preparation. Do not advance to V20.62 GoalContract until relationship identity, pair/type semantics, transactional readback and old-save compatibility gates have evidence.

## Priority tasks

1. **Pair-batch transaction atomicity:** trace `validateRelationshipProposals` → grouping/preflight → `syncRelationshipPair` → `executeAuthoritativeMutation` → Character and RelationEdge writes → post-commit readback. Add failure-injection tests between projection writes and verify a pair’s batch is wholly committed or rolled back; different character pairs remain independent.
2. **Version/stale-snapshot behavior:** test expectedWorldVersion changes, endpoint rename/name reuse, CharacterId mismatch, stale relation snapshots and nested Cruise transaction rollback. Do not infer identity from display names.
3. **Narrative commit boundary:** verify accepted Story segment persistence remains durable if a post-commit relationship projection fails. Keep the projection failure separately diagnosed; never roll back already accepted narrative content.
4. **All ingress comparison:** compare Story, runtime NPC generation, generated NPC candidate hooks, template bootstrap, no-template opening and manual CharacterScreen edits. AI candidate evidence gating must not be inserted into trusted manual/bootstrap paths or alter their contracts.
5. **Evidence classifier matrix:** continue false-positive/false-negative tests for Chinese/English negation, quoted/reported speech, “不但…而且”, correction scope, pronoun-only endpoint references, history/current reassertion and custom free-string labels. Preserve exact-substring semantics and fail-closed UNKNOWN for unresolved cases.
6. **Dormant cleanup API:** identify actual production callers for `removeAffinityPair(clearRelationships=false)`. If no caller exists, do not change its dormant semantics.
7. **Readback/event semantics:** keep `RELATIONSHIP_AFFINITY_PROJECTION` distinct from `RELATIONSHIP_CHANGED`; extend read-only proof and source inventory only where supported by actual writers and transaction events.

## Protected boundaries

No changes to Story/Interaction/Cruise, interaction scheduling, affinity formulas/drift, first meeting, male polygyny/female one-spouse rules, protagonist-exclusive policy, quick-gift/goodwill, Character lifecycle, purge, inheritance, new-round, world reset/time, faction payroll/economy, item ownership, combat, AI prompts/adult-content policy or save schema without a separately demonstrated defect and isolated approval.

Do not introduce RelationId, episodes, validFrom/validTo, tombstones, world epoch, Store unification or schema migration without proven real-save identity/rollback requirements and separate fixture-backed tests. No Vite troubleshooting or Browser E2E environment rebuild.

## Acceptance

- All current `test:*` scripts pass before edits.
- New tests cover pair transaction atomicity, rollback, retry/idempotency, readback, stale snapshot and post-commit narrative behavior.
- Existing protected mechanism hashes remain unchanged.
- Working tree and independently extracted final ZIP suites both pass.
- ZIP CRC, SHA-256, no-duplicate-member and extracted file hashes match the release tree.
- Real-save/browser/AI behavior remains explicitly UNVERIFIED unless actually tested.
